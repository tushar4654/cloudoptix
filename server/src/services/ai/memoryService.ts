/**
 * Memory Service — Lightweight Mem0-style memory layer
 * 
 * Extracts facts from conversations, stores them per-user in MongoDB,
 * and retrieves relevant memories to inject into future chat context.
 * 
 * Designed to be non-blocking: extraction happens asynchronously after
 * the response is sent to the user.
 */

import UserMemory, { IUserMemory } from '../../models/UserMemory';
import { completeChat } from './modelRouter';

const MAX_MEMORIES_PER_USER = 50;
const MAX_MEMORIES_IN_CONTEXT = 10;

/**
 * Retrieve relevant memories for a user to inject into the system prompt
 */
export async function retrieveMemories(userId: string): Promise<string> {
  try {
    const memories = await UserMemory.find({ userId })
      .sort({ usageCount: -1, lastUsed: -1 })
      .limit(MAX_MEMORIES_IN_CONTEXT)
      .lean();

    if (memories.length === 0) return '';

    // Update lastUsed and usageCount for retrieved memories
    const memoryIds = memories.map(m => m._id);
    await UserMemory.updateMany(
      { _id: { $in: memoryIds } },
      { $set: { lastUsed: new Date() }, $inc: { usageCount: 1 } }
    );

    // Format memories by category
    const grouped: Record<string, string[]> = {};
    for (const mem of memories) {
      const cat = mem.category || 'context';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(mem.fact);
    }

    let result = '\n## User Memory (remembered from previous conversations):\n';
    const categoryLabels: Record<string, string> = {
      preference: '🎯 Preferences',
      infrastructure: '🏗️ Infrastructure',
      budget: '💰 Budget',
      behavior: '📊 Behavior',
      context: '📝 Context',
    };

    for (const [cat, facts] of Object.entries(grouped)) {
      result += `\n### ${categoryLabels[cat] || cat}\n`;
      for (const fact of facts) {
        result += `- ${fact}\n`;
      }
    }

    return result;
  } catch (error) {
    console.error('[Memory] Error retrieving memories:', error);
    return '';
  }
}

/**
 * Extract facts from a conversation turn and store them as memories.
 * This runs asynchronously (fire-and-forget) so it doesn't block the response.
 */
export async function extractAndStoreMemories(
  userId: string,
  userMessage: string,
  assistantResponse: string,
  conversationId?: string
): Promise<void> {
  try {
    // Skip very short messages or greetings
    if (userMessage.length < 20) return;
    const lowerMsg = userMessage.toLowerCase();
    if (['hello', 'hi', 'hey', 'thanks', 'bye', 'ok', 'yes', 'no'].some(g => lowerMsg.startsWith(g))) return;

    const extractionPrompt = `Analyze this conversation turn and extract any IMPORTANT facts about the user that should be remembered for future conversations. Only extract facts that are genuinely useful for a cloud cost optimization assistant.

USER MESSAGE: "${userMessage}"
ASSISTANT RESPONSE: "${assistantResponse.slice(0, 500)}"

Rules:
- Only extract CONCRETE facts (preferences, infrastructure details, budget info, behavioral patterns)
- Do NOT extract generic statements or questions
- Each fact should be a single clear sentence
- If there are no meaningful facts to extract, return an empty array
- Maximum 3 facts per turn

Respond ONLY with valid JSON (no markdown):
{
  "facts": [
    {
      "fact": "User prefers AWS over other cloud providers",
      "category": "preference"
    }
  ]
}

Categories: preference, infrastructure, budget, behavior, context`;

    const result = await completeChat({
      messages: [{ role: 'user', content: extractionPrompt }],
      maxTokens: 512,
      temperature: 0.1,
    });

    const jsonMatch = result.content.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || [null, result.content];
    const parsed = JSON.parse(jsonMatch[1] || result.content);
    const facts = parsed.facts || [];

    if (facts.length === 0) return;

    // Check for duplicate facts
    const existingMemories = await UserMemory.find({ userId }).lean();
    const existingFacts = new Set(existingMemories.map(m => m.fact.toLowerCase()));

    let storedCount = 0;
    for (const item of facts) {
      if (!item.fact || item.fact.length < 10) continue;

      // Check for semantic duplicates (simple substring check)
      const lowerFact = item.fact.toLowerCase();
      const isDuplicate = [...existingFacts].some(existing =>
        existing.includes(lowerFact.slice(0, 30)) || lowerFact.includes(existing.slice(0, 30))
      );

      if (isDuplicate) {
        // Update confidence of existing similar memory
        await UserMemory.findOneAndUpdate(
          { userId, fact: { $regex: lowerFact.slice(0, 30), $options: 'i' } },
          { $set: { lastUsed: new Date() }, $inc: { usageCount: 1, confidence: 0.05 } }
        );
        continue;
      }

      await UserMemory.create({
        userId,
        fact: item.fact,
        category: item.category || 'context',
        confidence: 0.8,
        source: conversationId || '',
      });

      existingFacts.add(lowerFact);
      storedCount++;
    }

    // Enforce per-user memory limit (keep most used, delete oldest unused)
    const totalMemories = await UserMemory.countDocuments({ userId });
    if (totalMemories > MAX_MEMORIES_PER_USER) {
      const toDelete = totalMemories - MAX_MEMORIES_PER_USER;
      const oldest = await UserMemory.find({ userId })
        .sort({ usageCount: 1, lastUsed: 1 })
        .limit(toDelete);
      await UserMemory.deleteMany({ _id: { $in: oldest.map(m => m._id) } });
    }

    if (storedCount > 0) {
      console.log(`[Memory] Stored ${storedCount} new memories for user ${userId}`);
    }
  } catch (error) {
    console.error('[Memory] Error extracting memories:', error);
    // Non-blocking — don't throw
  }
}

/**
 * Get memory stats for a user (for UI display)
 */
export async function getMemoryStats(userId: string): Promise<{
  totalMemories: number;
  categories: Record<string, number>;
  topFacts: string[];
}> {
  try {
    const memories = await UserMemory.find({ userId }).lean();
    const categories: Record<string, number> = {};
    for (const mem of memories) {
      categories[mem.category] = (categories[mem.category] || 0) + 1;
    }

    const topFacts = memories
      .sort((a, b) => b.usageCount - a.usageCount)
      .slice(0, 5)
      .map(m => m.fact);

    return {
      totalMemories: memories.length,
      categories,
      topFacts,
    };
  } catch (error) {
    console.error('[Memory] Error getting stats:', error);
    return { totalMemories: 0, categories: {}, topFacts: [] };
  }
}

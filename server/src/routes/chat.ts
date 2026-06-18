import { Router, Response, Request } from 'express';
import { auth, AuthRequest } from '../middleware/auth';
import { gatherServiceCostData } from './recommendations';
import { searchKnowledgeBase, multiQuerySearch, getKnowledgeBaseStats } from '../services/ai/vectorSearch';
import { classifyIntent, ClassificationResult } from '../services/ai/intentClassifier';
import { transformQuery, TransformResult } from '../services/ai/queryTransformer';
import { completeChat, streamChat, getModelRouterStatus } from '../services/ai/modelRouter';
import { retrieveMemories, extractAndStoreMemories, getMemoryStats } from '../services/ai/memoryService';
import Conversation from '../models/Conversation';

const router = Router();

// Response cache (L3)
const responseCache = new Map<string, { response: any; timestamp: number }>();
const RESPONSE_CACHE_TTL = 10 * 60 * 1000; // 10 minutes

/**
 * Enhanced RAG Pipeline:
 * 1. Classify intent
 * 2. Transform query (HyDE / decomposition / expansion)
 * 3. Hybrid search (vector + BM25 + RRF + rerank)
 * 4. Build context-aware prompt
 * 5. Generate response
 */
async function buildEnhancedPrompt(userId: string, userMessage: string): Promise<{
  prompt: string;
  citations: string[];
  pipelineMetadata: {
    intent: string;
    strategy: string;
    docsRetrieved: number;
    searchTimeMs: number;
  };
}> {
  const pipelineStart = Date.now();

  // Step 0: Retrieve user memories
  const userMemoryContext = await retrieveMemories(userId);
  if (userMemoryContext) {
    console.log(`[Pipeline] Memory context loaded for user ${userId}`);
  }

  // Step 1: Classify intent
  const classification = await classifyIntent(userMessage);
  console.log(`[Pipeline] Intent: ${classification.intent} (${(classification.confidence * 100).toFixed(0)}%)`);

  // Step 2: Handle greetings/off-topic without RAG
  if (classification.intent === 'greeting' || classification.intent === 'off_topic') {
    return {
      prompt: `You are CloudOptix AI, a friendly cloud cost optimization assistant. Respond naturally to the user's greeting or off-topic message. If off-topic, gently redirect to cloud cost topics.`,
      citations: [],
      pipelineMetadata: {
        intent: classification.intent,
        strategy: 'passthrough',
        docsRetrieved: 0,
        searchTimeMs: Date.now() - pipelineStart,
      },
    };
  }

  // Step 3: Gather infrastructure context (only for cost/optimization queries)
  let contextString = 'No active infrastructure data found.';
  const needsCostContext = ['cost_query', 'optimization'].includes(classification.intent);

  if (needsCostContext) {
    try {
      const costData = await gatherServiceCostData(userId);
      if (costData.services && costData.services.length > 0) {
        // Smart filtering: only include services mentioned in the query
        const mentionedServices = classification.entities.services || [];
        const relevantServices = mentionedServices.length > 0
          ? costData.services.filter((s: any) =>
              mentionedServices.some(ms =>
                s.service.toLowerCase().includes(ms.toLowerCase()) ||
                ms.toLowerCase().includes(s.service.toLowerCase().split(' ')[0])
              )
            )
          : costData.services.slice(0, 10); // Default: top 10

        const servicesToShow = relevantServices.length > 0 ? relevantServices : costData.services.slice(0, 10);

        contextString = `Total Monthly Spend: $${costData.totalCost.toFixed(2)}
Connected Accounts: ${costData.accounts.map((a: any) => `${a.name} (${a.provider})`).join(', ')}
${mentionedServices.length > 0 ? `Filtered Services (matching: ${mentionedServices.join(', ')})` : 'Top Services'}:
${servicesToShow.map((s: any) => `- ${s.service} (${s.provider}): $${s.cost.toFixed(2)}/mo (CPU: ${s.cpuAvg}%, Mem: ${s.memAvg}%)`).join('\n')}
`;
      }
    } catch (e) {
      console.error('Failed to gather context for chat:', e);
    }
  }

  // Step 4: Transform query for better retrieval
  const transformed = await transformQuery(userMessage, classification);
  console.log(`[Pipeline] Strategy: ${transformed.strategy}, Queries: ${transformed.transformedQueries.length}`);

  // Step 5: Hybrid search with transformed queries
  const searchStart = Date.now();
  let knowledgeContext = '';
  const citations: string[] = [];

  try {
    // Use multi-query search for decomposed/expanded queries
    const searchOptions: any = {
      limit: 5,
      minScore: 0.1,
    };

    // Apply provider filter from intent classification
    if (classification.entities.providers?.length === 1) {
      searchOptions.provider = classification.entities.providers[0];
    }

    let results;
    if (transformed.transformedQueries.length > 1) {
      results = await multiQuerySearch(transformed.transformedQueries, searchOptions);
    } else {
      results = await searchKnowledgeBase(transformed.transformedQueries[0], searchOptions);
    }

    if (results.length > 0) {
      knowledgeContext = `\n\n## Retrieved Knowledge Base (${results.length} documents, use for ACCURATE pricing):
${results.map((r, i) => {
  citations.push(r.document.title);
  return `[Source ${i + 1}: ${r.document.title}] (relevance: ${(r.score * 100).toFixed(0)}%${r.source ? `, via: ${r.source}` : ''})
${r.document.content.slice(0, 800)}`;
}).join('\n\n---\n\n')}`;
    }
  } catch (e) {
    console.error('Failed to search knowledge base for chat:', e);
  }

  const searchTimeMs = Date.now() - searchStart;

  // Step 6: Build intent-optimized system prompt
  const intentGuidelines = getIntentGuidelines(classification.intent);

  const prompt = `You are CloudOptix AI, an expert cloud cost optimization assistant powered by a RAG pipeline with verified cloud pricing data.

## User's Cloud Infrastructure (LIVE DATA):
${contextString}
${knowledgeContext}
${userMemoryContext}

## CloudOptix Platform Navigation Guide:
When users ask about features, where to find things, or need guidance, direct them to these pages:
- **Dashboard** (/) — Total spend overview, savings, spending trend charts, cloud distribution
- **Recommendations** (/recommendations) — AI-generated cost optimization with savings estimates
- **Codebase Analysis** (/codebase) — Repository scanning for serverless candidates and cloud lock-in
- **Services** (/services) — Per-service cost breakdown with projections
- **Resources** (/resources) — Resource inventory with CPU/memory utilization
- **Kubernetes** (/kubernetes) — Namespace-level cost tracking for EKS/GKE/AKS
- **Commitments** (/commitments) — Reserved Instances and Savings Plans tracking
- **Budgets & Alerts** (/budgets) — Spending limits and alert thresholds
- **Connect Account** (/onboarding) — Add new AWS/GCP/Azure accounts

## Response Guidelines:
${intentGuidelines}
- Format responses with clean markdown: **bold** for emphasis, bullet points for lists, tables for comparisons
- When citing pricing data, always reference the knowledge base source
- Be conversational but precise with numbers
- When guiding users to pages, mention the page name in bold`;

  return {
    prompt,
    citations,
    pipelineMetadata: {
      intent: classification.intent,
      strategy: transformed.strategy,
      docsRetrieved: citations.length,
      searchTimeMs,
    },
  };
}

/**
 * Get intent-specific response guidelines.
 */
function getIntentGuidelines(intent: string): string {
  switch (intent) {
    case 'cost_query':
      return `- Answer with EXACT numbers from the user's live infrastructure data
- Show totals, breakdowns, and trends
- Highlight the most expensive items
- If asked about a specific service, focus on that service's data`;

    case 'optimization':
      return `- Provide ACTIONABLE recommendations with specific savings estimates
- Show the math: current cost → projected cost = savings
- Cite specific pricing data from the knowledge base
- Include implementation steps
- Rate each recommendation by effort (low/medium/high) and risk`;

    case 'comparison':
      return `- Create a clear comparison TABLE with pricing data from the knowledge base
- Compare equivalent tiers/sizes across providers
- Highlight the cheapest option and any caveats
- Include both on-demand and reserved/committed pricing`;

    case 'architecture':
      return `- Recommend the best approach based on workload characteristics
- Cite cost benchmarks from the knowledge base
- Consider: latency, scalability, cost, complexity
- Provide a clear recommendation with reasoning`;

    case 'general_cloud':
    default:
      return `- Answer accurately based on the knowledge base
- Use specific pricing numbers when available
- If the user asks about their infrastructure, reference their live data`;
  }
}

/**
 * POST /api/chat
 * Standard (non-streaming) chat endpoint with enhanced RAG pipeline
 */
router.post('/', auth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const { message, conversationHistory = [], conversationId } = req.body;

    if (!message) {
      res.status(400).json({ error: 'Message is required' });
      return;
    }

    // Check response cache
    const cacheKey = `resp:${message.toLowerCase().trim().slice(0, 200)}:${userId}`;
    const cached = responseCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < RESPONSE_CACHE_TTL && !conversationId) {
      console.log('[Chat] Response cache hit');
      res.json(cached.response);
      return;
    }

    // Build RAG-enhanced system prompt
    const { prompt: systemPrompt, citations, pipelineMetadata } = await buildEnhancedPrompt(userId, message);

    // Use model router with automatic failover (NVIDIA → OpenRouter free → OpenRouter paid)
    const result = await completeChat({
      messages: [
        { role: 'system', content: systemPrompt },
        ...conversationHistory.slice(-10),
        { role: 'user', content: message },
      ],
      maxTokens: 2048,
      temperature: 0.7,
    });

    const aiResponse = result.content;

    // Persist conversation
    let savedConversationId = conversationId;
    try {
      if (conversationId) {
        await Conversation.findOneAndUpdate(
          { _id: conversationId, userId },
          {
            $push: {
              messages: [
                { role: 'user', content: message, timestamp: new Date() },
                { role: 'assistant', content: aiResponse, timestamp: new Date(), citations },
              ],
            },
          }
        );
      } else {
        const title = message.length > 50 ? message.slice(0, 50) + '...' : message;
        const conversation = await Conversation.create({
          userId,
          title,
          messages: [
            { role: 'user', content: message, timestamp: new Date() },
            { role: 'assistant', content: aiResponse, timestamp: new Date(), citations },
          ],
        });
        savedConversationId = conversation._id;
      }
    } catch (e) {
      console.error('Failed to persist conversation:', e);
    }

    const responsePayload = {
      reply: aiResponse,
      citations,
      conversationId: savedConversationId,
      pipeline: { ...pipelineMetadata, model: result.model, provider: result.provider },
    };

    // Cache the response
    responseCache.set(cacheKey, { response: responsePayload, timestamp: Date.now() });

    res.json(responsePayload);

    // Extract memories async (fire-and-forget, don't block response)
    extractAndStoreMemories(userId, message, aiResponse, savedConversationId?.toString()).catch(() => {});
  } catch (error) {
    console.error('Chat API error:', error);
    res.status(500).json({ error: 'Failed to process chat request' });
  }
});

/**
 * POST /api/chat/stream
 * SSE streaming chat endpoint with enhanced RAG pipeline
 */
router.post('/stream', auth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const { message, conversationHistory = [], conversationId } = req.body;

    if (!message) {
      res.status(400).json({ error: 'Message is required' });
      return;
    }

    // Set SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    // Build RAG-enhanced system prompt (sends retrieval metadata first)
    const { prompt: systemPrompt, citations, pipelineMetadata } = await buildEnhancedPrompt(userId, message);

    // Send pipeline metadata as first event
    res.write(`data: ${JSON.stringify({
      type: 'retrieval',
      ...pipelineMetadata,
    })}\n\n`);

    // Send citations as second event
    res.write(`data: ${JSON.stringify({ type: 'citations', citations })}\n\n`);

    // Use model router with automatic failover (NVIDIA → OpenRouter free → OpenRouter paid)
    await streamChat(
      {
        messages: [
          { role: 'system', content: systemPrompt },
          ...conversationHistory.slice(-10),
          { role: 'user', content: message },
        ],
        maxTokens: 2048,
        temperature: 0.7,
      },
      {
        onToken: (token) => {
          res.write(`data: ${JSON.stringify({ type: 'token', content: token })}\n\n`);
        },
        onDone: async (fullResponse, model, provider) => {
          // Save conversation
          let savedConversationId = conversationId;
          try {
            if (conversationId) {
              await Conversation.findOneAndUpdate(
                { _id: conversationId, userId },
                {
                  $push: {
                    messages: {
                      $each: [
                        { role: 'user', content: message, timestamp: new Date() },
                        { role: 'assistant', content: fullResponse, timestamp: new Date(), citations },
                      ],
                    },
                  },
                }
              );
            } else {
              const title = message.length > 50 ? message.slice(0, 50) + '...' : message;
              const conversation = await Conversation.create({
                userId,
                title,
                messages: [
                  { role: 'user', content: message, timestamp: new Date() },
                  { role: 'assistant', content: fullResponse, timestamp: new Date(), citations },
                ],
              });
              savedConversationId = conversation._id;
            }
          } catch (e) {
            console.error('Failed to persist conversation:', e);
          }

          res.write(`data: ${JSON.stringify({
            type: 'done',
            conversationId: savedConversationId,
            pipeline: { ...pipelineMetadata, model, provider },
          })}\n\n`);
          res.end();

          // Extract memories async (fire-and-forget)
          extractAndStoreMemories(userId, message, fullResponse, savedConversationId?.toString()).catch(() => {});
        },
        onError: (error) => {
          res.write(`data: ${JSON.stringify({ type: 'error', error })}\n\n`);
          res.end();
        },
      }
    );
  } catch (error) {
    console.error('Chat stream error:', error);
    res.write(`data: ${JSON.stringify({ type: 'error', error: 'Stream failed' })}\n\n`);
    res.end();
  }
});

/**
 * GET /api/chat/status
 * Knowledge base and pipeline health status
 */
router.get('/status', auth, async (req: AuthRequest, res: Response) => {
  try {
    const stats = await getKnowledgeBaseStats();
    const modelStatus = getModelRouterStatus();
    const memStats = await getMemoryStats(req.userId!);
    res.json({
      status: 'healthy',
      knowledgeBase: stats,
      modelRouter: modelStatus,
      memory: memStats,
      features: {
        hybridSearch: true,
        multiModelFailover: true,
        intentClassification: true,
        queryTransformation: true,
        streaming: true,
        memoryLayer: true,
      },
    });
  } catch (error) {
    console.error('Status check error:', error);
    res.status(500).json({ error: 'Failed to get status' });
  }
});

/**
 * GET /api/chat/conversations
 */
router.get('/conversations', auth, async (req: AuthRequest, res: Response) => {
  try {
    const conversations = await Conversation.find({ userId: req.userId })
      .select('title messages createdAt updatedAt')
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();

    const summaries = conversations.map(conv => ({
      id: conv._id,
      title: conv.title,
      messageCount: conv.messages.length,
      lastMessage: conv.messages[conv.messages.length - 1]?.content?.slice(0, 100),
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt,
    }));

    res.json({ conversations: summaries });
  } catch (error) {
    console.error('List conversations error:', error);
    res.status(500).json({ error: 'Failed to list conversations' });
  }
});

/**
 * GET /api/chat/conversations/:id
 */
router.get('/conversations/:id', auth, async (req: AuthRequest, res: Response) => {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!conversation) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }

    res.json({ conversation });
  } catch (error) {
    console.error('Get conversation error:', error);
    res.status(500).json({ error: 'Failed to get conversation' });
  }
});

/**
 * DELETE /api/chat/conversations/:id
 */
router.delete('/conversations/:id', auth, async (req: AuthRequest, res: Response) => {
  try {
    const result = await Conversation.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!result) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }

    res.json({ message: 'Conversation deleted' });
  } catch (error) {
    console.error('Delete conversation error:', error);
    res.status(500).json({ error: 'Failed to delete conversation' });
  }
});

/**
 * PATCH /api/chat/conversations/:id/messages/:messageIndex/feedback
 * Submit feedback for a specific chat message
 */
router.patch('/conversations/:id/messages/:messageIndex/feedback', auth, async (req: AuthRequest, res: Response) => {
  try {
    const { feedback } = req.body;
    const messageIndex = parseInt(req.params.messageIndex as string, 10);

    if (!['positive', 'negative'].includes(feedback)) {
      res.status(400).json({ error: 'Feedback must be "positive" or "negative"' });
      return;
    }

    const conversation = await Conversation.findOne({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!conversation) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }

    if (messageIndex < 0 || messageIndex >= conversation.messages.length) {
      res.status(400).json({ error: 'Invalid message index' });
      return;
    }

    conversation.messages[messageIndex].feedback = feedback;
    await conversation.save();

    console.log(`[ChatFeedback] ${feedback === 'positive' ? '👍' : '👎'} Message ${messageIndex} in conversation ${req.params.id}`);
    res.json({ success: true, messageIndex, feedback });
  } catch (error) {
    console.error('Chat feedback error:', error);
    res.status(500).json({ error: 'Failed to submit feedback' });
  }
});

export default router;


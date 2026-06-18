/**
 * RAG-Powered Recommendation Engine
 * Uses MongoDB Atlas Vector Search to retrieve relevant pricing/best-practice knowledge,
 * then generates grounded recommendations with chain-of-thought reasoning and citations.
 */

import { searchKnowledgeBase, multiQuerySearch, SearchResult } from './vectorSearch';
import { completeChat } from './modelRouter';
import { verifyWithCritic, quickSanityCheck } from './verifierAgent';

export interface ResourceData {
  provider: 'aws' | 'gcp' | 'azure';
  resourceType: string;
  resourceId: string;
  resourceName?: string;
  currentCost: number;
  utilizationMetrics?: {
    cpu?: number;
    memory?: number;
    network?: number;
    storage?: number;
  };
  metadata?: Record<string, any>;
}

export interface CostData {
  provider: 'aws' | 'gcp' | 'azure';
  dailyCosts: { date: string; cost: number }[];
  serviceCosts: { service: string; cost: number }[];
  totalMonthly: number;
}

export interface AIRecommendation {
  type: 'rightsizing' | 'unused' | 'commitment' | 'scheduling' | 'architecture';
  title: string;
  description: string;
  resourceId?: string;
  resourceName?: string;
  service: string;
  provider: 'aws' | 'gcp' | 'azure';
  currentCost: number;
  projectedCost: number;
  savings: number;
  savingsPercent: number;
  effort: 'low' | 'medium' | 'high';
  risk: 'low' | 'medium' | 'high';
  implementationSteps: string[];
  aiConfidence: number;
  reasoning: string;
  citations?: string[];
  reasoningChain?: string[];
}

/**
 * Call AI model via model router (NVIDIA NIM → OpenRouter free → OpenRouter paid)
 */
async function callOpenRouter(
  messages: Array<{ role: string; content: string }>,
  maxTokens: number = 2048,
  temperature: number = 0.4
): Promise<string> {
  const result = await completeChat({ messages, maxTokens, temperature });
  return result.content;
}

/**
 * Build semantic search queries based on service data
 */
function buildSearchQueries(service: {
  service: string;
  provider: string;
  cost: number;
  cpuAvg: number;
  memAvg: number;
  resourceType: string;
}): string[] {
  const queries: string[] = [];
  const svcLower = service.service.toLowerCase();

  // Core pricing query
  queries.push(
    `${service.provider.toUpperCase()} ${service.service} pricing cost optimization`
  );

  // Utilization-based query
  if (service.cpuAvg < 40) {
    queries.push(`rightsizing ${service.resourceType} with low CPU utilization ${service.provider}`);
  }
  if (service.memAvg < 30) {
    queries.push(`over-provisioned memory ${service.resourceType} optimization`);
  }

  // Service-specific queries
  if (svcLower.includes('rds') || svcLower.includes('aurora') || svcLower.includes('database') || svcLower.includes('sql')) {
    queries.push(`database reserved instance pricing ${service.provider}`);
    queries.push(`database cost optimization caching read replica`);
  }
  if (svcLower.includes('ec2') || svcLower.includes('compute') || svcLower.includes('vm')) {
    queries.push(`compute reserved instance savings plan pricing ${service.provider}`);
    if (service.cpuAvg < 20) {
      queries.push(`spot instance strategy batch processing ${service.provider}`);
    }
  }
  if (svcLower.includes('s3') || svcLower.includes('storage') || svcLower.includes('blob')) {
    queries.push(`storage tiering lifecycle policy ${service.provider}`);
  }
  if (svcLower.includes('lambda') || svcLower.includes('function')) {
    queries.push(`serverless function memory optimization pricing`);
  }

  // Commitment query for high-cost services
  if (service.cost > 100) {
    queries.push(`reserved instance committed use discount savings ${service.provider}`);
  }

  return queries.slice(0, 4); // Limit to 4 queries per service
}

/**
 * Format retrieved knowledge documents into context for the LLM
 */
function formatKnowledgeContext(results: SearchResult[]): string {
  if (results.length === 0) {
    return 'No specific pricing data available. Use general cloud optimization knowledge.';
  }

  return results.map((r, i) => {
    const doc = r.document;
    return `[Source ${i + 1}: ${doc.title}] (relevance: ${(r.score * 100).toFixed(0)}%)
${doc.content}`;
  }).join('\n\n---\n\n');
}

/**
 * Verify a recommendation's math and quality
 */
function verifyRecommendation(
  rec: AIRecommendation,
  originalCost: number,
  retrievedDocs: string[]
): { valid: boolean; fixedRec?: AIRecommendation; reason?: string } {
  // Check 1: Savings can't exceed current cost
  if (rec.savings > originalCost) {
    rec.savings = originalCost * 0.3;
    rec.projectedCost = originalCost - rec.savings;
    rec.savingsPercent = 30;
    rec.aiConfidence = Math.min(rec.aiConfidence, 60);
  }

  // Check 2: Projected cost must be non-negative
  if (rec.projectedCost < 0) {
    rec.projectedCost = originalCost * 0.7;
    rec.savings = originalCost - rec.projectedCost;
    rec.savingsPercent = Math.round((rec.savings / originalCost) * 100);
  }

  // Check 3: Math consistency
  const expectedSavingsPercent = originalCost > 0 ? Math.round((rec.savings / originalCost) * 100) : 0;
  if (Math.abs(expectedSavingsPercent - rec.savingsPercent) > 5) {
    rec.savingsPercent = expectedSavingsPercent;
  }

  // Check 4: Projected cost + savings should ≈ current cost
  const totalCheck = rec.projectedCost + rec.savings;
  if (Math.abs(totalCheck - originalCost) > originalCost * 0.1) {
    rec.projectedCost = originalCost - rec.savings;
  }

  // Check 5: Reject very low confidence
  if (rec.aiConfidence < 30) {
    return { valid: false, reason: `Confidence too low: ${rec.aiConfidence}%` };
  }

  // Check 6: Reject zero or negative savings
  if (rec.savings <= 0) {
    return { valid: false, reason: 'No actual savings identified' };
  }

  return { valid: true, fixedRec: rec };
}

/**
 * Generate a single RAG-powered recommendation for a service
 */
export async function generateRAGRecommendation(
  service: {
    service: string;
    provider: string;
    cost: number;
    cpuAvg: number;
    memAvg: number;
    resourceType: string;
    accountId: string;
  }
): Promise<AIRecommendation | null> {
  try {
    // Step 1: Build search queries based on service characteristics
    const queries = buildSearchQueries(service);
    console.log(`[RAG] Searching knowledge base with ${queries.length} queries for: ${service.service}`);

    // Step 2: Retrieve relevant knowledge documents
    const knowledgeResults = await multiQuerySearch(queries, {
      provider: service.provider as any,
      limit: 5,
      minScore: 0.15,
    });

    // Also search without provider filter for general best practices
    const generalResults = await multiQuerySearch(
      [`${service.resourceType} optimization best practices`, `cost benchmark cloud spending`],
      { limit: 3, minScore: 0.15 }
    );

    // Merge and deduplicate
    const allResults = [...knowledgeResults];
    const seenTitles = new Set(knowledgeResults.map(r => r.document.title));
    for (const r of generalResults) {
      if (!seenTitles.has(r.document.title)) {
        allResults.push(r);
      }
    }

    console.log(`[RAG] Retrieved ${allResults.length} knowledge documents`);

    // Step 3: Format context
    const knowledgeContext = formatKnowledgeContext(allResults);
    const citations = allResults.map(r => r.document.title);

    // Step 4: Chain-of-thought prompt with few-shot example
    const systemPrompt = `You are a cloud cost optimization expert with access to a verified knowledge base of cloud pricing data and best practices.

CRITICAL RULES:
1. Base ALL cost calculations on the pricing data provided in the Knowledge Base below
2. Show your reasoning step-by-step
3. Be specific — cite exact prices, instance types, and percentages from the knowledge base
4. If the knowledge base doesn't have exact pricing for this service, clearly state assumptions
5. Savings estimates must be mathematically correct and verifiable
6. NEVER suggest savings greater than the current cost
7. confidence should reflect how much KB data supports the recommendation (0-100)

EXAMPLE of correct output:
{
  "reasoning_chain": [
    "Step 1: Current cost is $150/mo for an m5.xlarge instance (4 vCPU, 16GB RAM)",
    "Step 2: CPU utilization is only 18%, suggesting the instance is oversized",
    "Step 3: A t3.medium (2 vCPU, 4GB) costs $30.37/mo — adequate for <20% CPU load",
    "Step 4: Savings = $150 - $30.37 = $119.63/mo (79.8% reduction)"
  ],
  "recommendation": {
    "type": "rightsizing",
    "title": "Downsize EC2 m5.xlarge to t3.medium",
    "description": "CPU utilization at 18% indicates this instance is heavily over-provisioned. Switching to t3.medium saves $119.63/mo while maintaining adequate capacity for current workload.",
    "projectedCost": 30.37,
    "savings": 119.63,
    "savingsPercent": 79,
    "effort": "low",
    "risk": "low",
    "implementationSteps": ["Create AMI backup", "Launch t3.medium with same config", "Validate application performance", "Terminate old instance"],
    "confidence": 92
  }
}`;

    const userPrompt = `## Retrieved Knowledge Base (USE THESE FACTS for pricing calculations):

${knowledgeContext}

---

## Service to Analyze:
- Name: ${service.service}
- Provider: ${service.provider.toUpperCase()}
- Monthly Cost: $${service.cost.toFixed(2)}
- Resource Type: ${service.resourceType}
- CPU Utilization: ${service.cpuAvg}% (30-day average)
- Memory Utilization: ${service.memAvg}% (30-day average)

## Task:
Generate 1 specific, actionable cost optimization recommendation for this service.

Think step by step:
1. What does the knowledge base say about pricing for this type of resource?
2. Given the utilization metrics, what specific optimization is possible?
3. Calculate exact savings using the pricing data provided
4. What are the implementation steps?

IMPORTANT: savings MUST be less than or equal to $${service.cost.toFixed(2)} (current cost).

Respond ONLY with valid JSON (no markdown, no code blocks):
{
  "reasoning_chain": [
    "Step 1: [Your analysis of the pricing data]",
    "Step 2: [Your analysis of the utilization]",
    "Step 3: [Your savings calculation]"
  ],
  "recommendation": {
    "type": "rightsizing|unused|commitment|scheduling|architecture",
    "title": "Short actionable title",
    "description": "Detailed explanation citing specific pricing data from the knowledge base",
    "projectedCost": 67.89,
    "savings": 55.56,
    "savingsPercent": 45,
    "effort": "low|medium|high",
    "risk": "low|medium|high",
    "implementationSteps": ["step 1", "step 2", "step 3"],
    "confidence": 85
  }
}`;

    // Step 5: Call LLM with RAG context
    console.log(`[RAG] Calling LLM with ${allResults.length} knowledge docs for ${service.service}`);
    const content = await callOpenRouter(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      2048,
      0.3 // Lower temperature for more factual output
    );

    // Step 6: Parse response
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || [null, content];
    const parsed = JSON.parse(jsonMatch[1] || content);

    const rec = parsed.recommendation;
    if (!rec) return null;

    const rawRecommendation: AIRecommendation = {
      type: rec.type || 'rightsizing',
      title: rec.title || `Optimize ${service.service}`,
      description: rec.description || '',
      service: service.service,
      provider: service.provider as 'aws' | 'gcp' | 'azure',
      currentCost: service.cost,
      projectedCost: rec.projectedCost || service.cost * 0.7,
      savings: rec.savings || service.cost * 0.3,
      savingsPercent: rec.savingsPercent || 30,
      effort: rec.effort || 'medium',
      risk: rec.risk || 'low',
      implementationSteps: rec.implementationSteps || [],
      aiConfidence: rec.confidence || 70,
      reasoning: parsed.reasoning_chain?.join('\n') || rec.description,
      citations,
      reasoningChain: parsed.reasoning_chain || [],
    };

    // Step 6.5: Quick sanity check (rule-based, instant)
    const sanity = quickSanityCheck(rawRecommendation);
    if (!sanity.pass) {
      console.log(`[RAG] ❌ Sanity check failed for ${service.service}: ${sanity.reason}`);
      return null;
    }

    // Step 6.6: LLM Verifier Agent (Critic Pattern)
    const criticResult = await verifyWithCritic(
      rawRecommendation,
      allResults.map(r => ({ title: r.document.title, content: r.document.content, provider: r.document.provider })),
      { service: service.service, provider: service.provider, cost: service.cost, cpuAvg: service.cpuAvg, memAvg: service.memAvg }
    );

    if (!criticResult.verified) {
      console.log(`[RAG] ❌ Verifier rejected ${service.service} (score: ${criticResult.score}): ${criticResult.issues.join(', ')}`);
      return null;
    }

    // Lower confidence based on verifier score
    rawRecommendation.aiConfidence = Math.min(rawRecommendation.aiConfidence, criticResult.score);
    console.log(`[RAG] ✓ Verifier passed ${service.service} (score: ${criticResult.score}, feasibility: ${criticResult.feasibility})`);

    // Step 7: Verify recommendation (math checks)
    const verification = verifyRecommendation(rawRecommendation, service.cost, citations);
    if (!verification.valid) {
      console.log(`[RAG] ❌ Recommendation rejected for ${service.service}: ${verification.reason}`);
      return null;
    }

    console.log(`[RAG] ✓ Verified recommendation for ${service.service}: save $${verification.fixedRec!.savings.toFixed(2)}/mo (${verification.fixedRec!.savingsPercent}%)`);
    return verification.fixedRec!;
  } catch (error) {
    console.error(`[RAG] Error generating recommendation for ${service.service}:`, error);
    return null;
  }
}

/**
 * Generate AI-powered cost optimization recommendations using RAG pipeline
 * Uses batched parallel processing with concurrency control
 */
export async function generateAIRecommendations(
  resources: ResourceData[],
  costData: CostData[]
): Promise<AIRecommendation[]> {
  try {
    // For backward compatibility, convert resources to the service format
    const services = resources.map(r => ({
      service: r.resourceName || r.resourceType,
      provider: r.provider,
      cost: r.currentCost,
      cpuAvg: r.utilizationMetrics?.cpu || 50,
      memAvg: r.utilizationMetrics?.memory || 50,
      resourceType: r.resourceType,
      accountId: r.resourceId,
    }));

    const recommendations: AIRecommendation[] = [];
    const seenTypes = new Set<string>(); // Deduplication

    // Process in batches of 3 for speed
    const BATCH_SIZE = 3;
    const servicesToProcess = services.slice(0, 8);

    for (let i = 0; i < servicesToProcess.length; i += BATCH_SIZE) {
      const batch = servicesToProcess.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(
        batch.map(service => generateRAGRecommendation(service))
      );

      for (const result of results) {
        if (result.status === 'fulfilled' && result.value) {
          const rec = result.value;
          const dedupeKey = `${rec.service}:${rec.type}`;
          if (!seenTypes.has(dedupeKey)) {
            seenTypes.add(dedupeKey);
            recommendations.push(rec);
          }
        }
      }
    }

    console.log(`[RAG] Generated ${recommendations.length} verified recommendations`);
    return recommendations;
  } catch (error) {
    console.error('[RAG] Error in recommendation generation:', error);
    return [];
  }
}

function calculateTrend(dailyCosts: { date: string; cost: number }[]): string {
  if (dailyCosts.length < 7) return 'insufficient_data';
  const recent = dailyCosts.slice(-7);
  const earlier = dailyCosts.slice(-14, -7);
  const recentAvg = recent.reduce((sum, d) => sum + d.cost, 0) / recent.length;
  const earlierAvg = earlier.length > 0
    ? earlier.reduce((sum, d) => sum + d.cost, 0) / earlier.length
    : recentAvg;
  const change = earlierAvg > 0 ? ((recentAvg - earlierAvg) / earlierAvg) * 100 : 0;
  if (change > 10) return 'increasing';
  if (change < -10) return 'decreasing';
  return 'stable';
}

/**
 * Combine static analysis with AI recommendations
 */
export async function getEnhancedRecommendations(
  staticRecommendations: AIRecommendation[],
  resources: ResourceData[],
  costData: CostData[]
): Promise<AIRecommendation[]> {
  const aiRecommendations = await generateAIRecommendations(resources, costData);
  const allRecommendations = [...staticRecommendations];

  for (const aiRec of aiRecommendations) {
    const exists = allRecommendations.some(
      r => r.resourceId === aiRec.resourceId && r.type === aiRec.type
    );
    if (!exists) {
      allRecommendations.push(aiRec);
    }
  }

  allRecommendations.sort((a, b) => b.savings - a.savings);
  return allRecommendations;
}

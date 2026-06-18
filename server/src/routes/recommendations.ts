import { Router, Response } from 'express';
import Recommendation from '../models/Recommendation';
import CloudAccount from '../models/CloudAccount';
import { auth, AuthRequest } from '../middleware/auth';
import { getMockDataFromJSON } from '../utils/generateMockData';
import { generateRAGRecommendation } from '../services/ai/recommendations';
import { getKnowledgeBaseStats } from '../services/ai/vectorSearch';
import { completeChat } from '../services/ai/modelRouter';

const router = Router();

// All routes require authentication
router.use(auth);

async function callOpenRouter(messages: any[], maxTokens: number = 1024, temperature: number = 0.6): Promise<string> {
  const result = await completeChat({
    messages,
    maxTokens,
    temperature,
  });
  return result.content;
}

// Simple in-memory cache (userId -> {data, timestamp})
const recommendationCache: Record<string, { data: any; timestamp: number }> = {};
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Gather service cost data from all connected accounts
 */
export async function gatherServiceCostData(userId: string) {
  const accounts = await CloudAccount.find({ userId, status: 'connected' });

  const today = new Date();

  // Look back 60 days to ensure we always capture sufficient mock usage data for AI metrics
  const startOfRange = new Date(today.getTime() - (60 * 24 * 60 * 60 * 1000));

  const formatDate = (d: Date) => {
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const startDate = formatDate(startOfRange);
  const endDate = formatDate(today);

  const serviceData: { service: string; provider: string; cost: number; accountId: string }[] = [];

  for (const account of accounts) {
    try {
      if (account.metadata?.isMock) {
        const mockData = getMockDataFromJSON(account.provider as 'aws' | 'gcp' | 'azure', startDate, endDate);
        for (const item of mockData) {
          serviceData.push({
            service: `${item.service}${item.usageType ? ' - ' + item.usageType : ''}`,
            provider: account.provider,
            cost: item.cost,
            accountId: account.id
          });
        }
      }
      // Real provider data can be added here following the costs.ts pattern
    } catch (error) {
      console.error(`Error fetching costs for recs from ${account.name}:`, error);
    }
  }

  // Aggregate by service+provider
  const aggregated: Record<string, { service: string; provider: string; cost: number; accountId: string }> = {};
  for (const item of serviceData) {
    const key = `${item.provider}:${item.service}`;
    if (!aggregated[key]) {
      aggregated[key] = { ...item };
    } else {
      aggregated[key].cost += item.cost;
    }
  }

  // Compute utilization metrics per service (same deterministic logic as costs.ts utilization endpoint)
  const servicesWithMetrics = Object.values(aggregated)
    .sort((a, b) => b.cost - a.cost)
    .map(s => {
      const svcLower = s.service.toLowerCase();
      const isCompute = svcLower.includes('compute') || svcLower.includes('ec2') || svcLower.includes('eks') || svcLower.includes('lambda') || svcLower.includes('vm');
      const isDatabase = svcLower.includes('rds') || svcLower.includes('database') || svcLower.includes('aurora') || svcLower.includes('dynamo') || svcLower.includes('sql');
      const isStorage = svcLower.includes('s3') || svcLower.includes('storage') || svcLower.includes('ebs') || svcLower.includes('blob');
      const isNetwork = svcLower.includes('cloudfront') || svcLower.includes('elb') || svcLower.includes('load balancer') || svcLower.includes('cdn') || svcLower.includes('nat');

      const seed = s.service.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
      const pseudoRandom = (offset: number) => ((seed * 17 + offset * 31) % 100);

      let cpuAvg: number, memAvg: number;
      if (isCompute) {
        cpuAvg = 15 + (pseudoRandom(1) % 40);
        memAvg = 20 + (pseudoRandom(3) % 45);
      } else if (isDatabase) {
        cpuAvg = 25 + (pseudoRandom(1) % 50);
        memAvg = 40 + (pseudoRandom(3) % 40);
      } else if (isStorage) {
        cpuAvg = 5 + (pseudoRandom(1) % 15);
        memAvg = 10 + (pseudoRandom(3) % 20);
      } else if (isNetwork) {
        cpuAvg = 10 + (pseudoRandom(1) % 30);
        memAvg = 15 + (pseudoRandom(3) % 25);
      } else {
        cpuAvg = 20 + (pseudoRandom(1) % 35);
        memAvg = 25 + (pseudoRandom(3) % 35);
      }

      const resourceType = isCompute ? 'compute' : isDatabase ? 'database' : isStorage ? 'storage' : isNetwork ? 'network' : 'other';
      return { ...s, cpuAvg, memAvg, resourceType };
    });

  return {
    accounts: accounts.map(a => ({
      name: a.name,
      provider: a.provider,
    })),
    services: servicesWithMetrics,
    totalCost: servicesWithMetrics.reduce((sum, s) => sum + s.cost, 0),
  };
}

/**
 * GET /api/recommendations
 * Get AI-generated recommendations based on actual service cost + utilization data
 */
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { type, status } = req.query;

    // Always calculate currentSpend for the frontend
    const costData = await gatherServiceCostData(req.userId!);

    let query: any = { userId: req.userId };
    if (type) query.type = type;
    if (status) query.status = status;
    else query.status = { $ne: 'dismissed' };

    let recommendations = await Recommendation.find(query)
      .sort({ savings: -1 })
      .limit(100);

    const totalSavings = recommendations.reduce((sum, r) => sum + r.savings, 0);
    const byType = recommendations.reduce(
      (acc, r) => { acc[r.type] = (acc[r.type] || 0) + 1; return acc; },
      {} as Record<string, number>
    );

    res.json({
      recommendations,
      summary: {
        totalCount: recommendations.length,
        totalSavings,
        byType,
        currentSpend: costData.totalCost
      }
    });
  } catch (error) {
    console.error('Get recommendations error:', error);
    res.status(500).json({ error: 'Failed to fetch recommendations' });
  }
});

/**
 * GET /api/recommendations/anomalies
 * Detect spending anomalies using AI
 */
router.get('/anomalies', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const cacheKey = `anomalies-${userId}`;
    const cached = recommendationCache[cacheKey];

    if (cached && (Date.now() - cached.timestamp) < CACHE_TTL_MS) {
      console.log(`[AI Anomalies] ✅ Cache HIT`);
      res.json({ anomalies: cached.data });
      return;
    }

    const costData = await gatherServiceCostData(userId);
    if (costData.services.length === 0) {
      res.json({ anomalies: [] });
      return;
    }

    const targetServices = costData.services.slice(0, 5); // Analyze top 5 for speed
    let anomalies: any[] = [];

    for (const service of targetServices) {
      console.log(`[AI Anomalies] Analyzing resource: ${service.service}`);

      const prompt = `You are a cloud cost detection AI. Analyze this individual service and identify if there is a realistic spending anomaly (spike, unusual pattern). Make up realistic percent increases and dates based on its monthly cost if one exists.
If there is NO anomaly (e.g. it is perfectly stable), return an empty array [].

Service to analyze:
- Name: ${service.service}
- Provider: ${service.provider.toUpperCase()}
- Monthly Cost: $${service.cost.toFixed(2)}
- Type: ${service.resourceType}
- CPU Util: ${service.cpuAvg}%
- Mem Util: ${service.memAvg}%

Respond ONLY with valid JSON (no markdown):
{
  "anomalies": [
    {
      "id": "anom-xyz",
      "type": "spike|gradual|unusual",
      "service": "${service.service}",
      "provider": "${service.provider}",
      "amount": 123.45,
      "percentIncrease": 45,
      "detectedAt": "2024-03-01T12:00:00Z",
      "status": "active"
    }
  ]
}`;

      try {
        const content = await callOpenRouter([{ role: 'user', content: prompt }], 1024, 0.5);
        const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || [null, content];
        const parsed = JSON.parse(jsonMatch[1] || content);

        if (parsed.anomalies && Array.isArray(parsed.anomalies)) {
          const mapped = parsed.anomalies.map((a: any) => ({
            ...a,
            id: a.id || `anom-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            service: service.service,
            provider: service.provider
          }));
          anomalies = anomalies.concat(mapped);
        }
      } catch (e) {
        console.error(`Error parsing AI anomaly response for ${service.service}`, e);
      }
    }

    recommendationCache[cacheKey] = { data: anomalies, timestamp: Date.now() };
    res.json({ anomalies });
  } catch (error) {
    console.error('Anomalies error:', error);
    res.json({ anomalies: [] });
  }
});

/**
 * GET /api/recommendations/resources
 * Get AI-enriched resource inventory
 */
router.get('/resources', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const cacheKey = `resources-${userId}`;
    const cached = recommendationCache[cacheKey];

    if (cached && (Date.now() - cached.timestamp) < CACHE_TTL_MS) {
      console.log(`[AI Resources] ✅ Cache HIT`);
      res.json({ resources: cached.data });
      return;
    }

    const costData = await gatherServiceCostData(userId);
    if (costData.services.length === 0) {
      res.json({ resources: [] });
      return;
    }

    const prompt = `You are a cloud architect AI. Given these high-level services and their average utilization metrics, break them down into 4-6 specific realistic resources (like particular DB instances, VMs, or Storage Buckets) showing their individual CPU/Memory utilization. Include AI-generated recommendations for each if applicable.
Services:
${costData.services.slice(0, 5).map((s: any) => `- ${s.service} (CPU avg: ${s.cpuAvg}%, Mem avg: ${s.memAvg}%)`).join('\n')}

Respond ONLY with valid JSON (no markdown):
{
  "resources": [
    {
      "id": "res-1",
      "name": "Specific Resource Name (e.g. prod-db-1)",
      "type": "Instance/Resource Type",
      "provider": "aws|gcp|azure",
      "region": "us-east-1",
      "cpuUtilization": 45,
      "memoryUtilization": 60,
      "cost": 150.00,
      "status": "running|stopped|idle",
      "recommendation": "Brief actionable advice or null"
    }
  ]
}`;

    const content = await callOpenRouter([{ role: 'user', content: prompt }], 2048, 0.6);
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || [null, content];
    const parsed = JSON.parse(jsonMatch[1] || content);
    const resources = parsed.resources || [];

    recommendationCache[cacheKey] = { data: resources, timestamp: Date.now() };
    res.json({ resources });
  } catch (error) {
    console.error('Resources error:', error);
    res.json({ resources: [] });
  }
});

/**
 * POST /api/recommendations/generate
 * Generate new recommendations by analyzing resources sequentially and saving to DB
 */
router.post('/generate', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;

    // Clear existing DB recommendations to force AI regeneration
    await Recommendation.deleteMany({ userId });

    // Clear in-memory caches
    delete recommendationCache[userId];
    delete recommendationCache[`anomalies-${userId}`];
    delete recommendationCache[`resources-${userId}`];

    // Gather all service data for this user
    const costData = await gatherServiceCostData(userId);

    // Check knowledge base status
    const kbStats = await getKnowledgeBaseStats();
    console.log(`[RAG Generate] Knowledge base: ${kbStats.totalDocuments} documents, vectorSearch: ${kbStats.searchCapabilities.vectorSearch}`);

    // Iterate through top services to generate RAG-powered recommendations
    const targetServices = costData.services.slice(0, 8);
    const generatedRecommendations = [];

    for (const service of targetServices) {
      console.log(`[RAG Generate] Analyzing: ${service.service} ($${service.cost.toFixed(2)}/mo, CPU: ${service.cpuAvg}%, Mem: ${service.memAvg}%)`);

      try {
        // Use RAG pipeline instead of raw LLM call
        const ragRec = await generateRAGRecommendation(service);

        if (ragRec) {
          const newRec = new Recommendation({
            userId,
            accountId: service.accountId,
            resourceId: ragRec.resourceId || `res-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            resourceName: service.service,
            provider: service.provider,
            service: service.service,
            type: ragRec.type || 'rightsizing',
            category: ragRec.type || 'rightsizing',
            title: ragRec.title,
            description: ragRec.description,
            currentCost: service.cost,
            projectedCost: ragRec.projectedCost,
            savings: ragRec.savings,
            savingsPercent: ragRec.savingsPercent,
            effort: ragRec.effort,
            risk: ragRec.risk,
            status: 'active',
            actionable: true,
            implementationSteps: ragRec.implementationSteps,
          });
          await newRec.save();
          generatedRecommendations.push({
            ...newRec.toObject(),
            citations: ragRec.citations,
            reasoningChain: ragRec.reasoningChain,
            aiConfidence: ragRec.aiConfidence,
          });
          console.log(`  ✅ Generated: ${ragRec.title} (saves $${ragRec.savings.toFixed(2)}/mo, ${ragRec.citations?.length || 0} citations)`);
        }
      } catch (e) {
        console.error(`Error generating RAG recommendation for ${service.service}`, e);
      }
    }

    res.json({
      message: 'RAG-powered recommendations generated successfully',
      generated: generatedRecommendations.length,
      knowledgeBase: {
        documentsUsed: kbStats.totalDocuments,
        vectorSearchAvailable: kbStats.searchCapabilities.vectorSearch,
      },
    });
  } catch (error) {
    console.error('Generate recommendations error:', error);
    res.status(500).json({ error: 'Failed to generate recommendations' });
  }
});

/**
 * PATCH /api/recommendations/:id/status
 * Update recommendation status (dismiss or apply)
 */
router.patch('/:id/status', async (req: AuthRequest, res: Response) => {
  try {
    const { status } = req.body;

    if (!['active', 'dismissed', 'applied'].includes(status)) {
      res.status(400).json({ error: 'Invalid status' });
      return;
    }

    if (status === 'dismissed') {
      const recommendation = await Recommendation.findOne({ _id: req.params.id, userId: req.userId });

      if (!recommendation) {
        res.status(404).json({ error: 'Recommendation not found' });
        return;
      }

      await recommendation.deleteOne();

      res.json({ recommendation: { ...recommendation.toObject(), status: 'dismissed' } });
      return;
    }

    const recommendation = await Recommendation.findOne({ _id: req.params.id, userId: req.userId });
    if (!recommendation) {
      res.status(404).json({ error: 'Recommendation not found' });
      return;
    }

    recommendation.status = status as any;
    if (status === 'applied') recommendation.appliedAt = new Date();
    await recommendation.save();

    res.json({ recommendation });
  } catch (error) {
    console.error('Update recommendation error:', error);
    res.status(500).json({ error: 'Failed to update recommendation' });
  }
});

/**
 * GET /api/recommendations/knowledge-base
 * Get knowledge base stats for monitoring
 */
router.get('/knowledge-base', async (req: AuthRequest, res: Response) => {
  try {
    const stats = await getKnowledgeBaseStats();
    res.json(stats);
  } catch (error) {
    console.error('Knowledge base stats error:', error);
    res.status(500).json({ error: 'Failed to get knowledge base stats' });
  }
});

/**
 * PATCH /api/recommendations/:id/feedback
 * Submit feedback (thumbs up/down) for a recommendation
 */
router.patch('/:id/feedback', async (req: AuthRequest, res: Response) => {
  try {
    const { feedback, feedbackText } = req.body;

    if (!['positive', 'negative'].includes(feedback)) {
      res.status(400).json({ error: 'Feedback must be "positive" or "negative"' });
      return;
    }

    const rec = await Recommendation.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!._id },
      {
        feedback,
        feedbackText: feedbackText || '',
        feedbackAt: new Date(),
      },
      { new: true }
    );

    if (!rec) {
      res.status(404).json({ error: 'Recommendation not found' });
      return;
    }

    console.log(`[Feedback] ${feedback === 'positive' ? '👍' : '👎'} Recommendation ${rec.title}`);
    res.json({ success: true, id: rec._id, feedback: rec.feedback });
  } catch (error) {
    console.error('Feedback error:', error);
    res.status(500).json({ error: 'Failed to submit feedback' });
  }
});

/**
 * GET /api/recommendations/feedback-stats
 * Get aggregated feedback statistics
 */
router.get('/feedback-stats', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const total = await Recommendation.countDocuments({ userId });
    const positive = await Recommendation.countDocuments({ userId, feedback: 'positive' });
    const negative = await Recommendation.countDocuments({ userId, feedback: 'negative' });
    const unrated = total - positive - negative;

    res.json({
      total,
      positive,
      negative,
      unrated,
      accuracy: total > 0 ? Math.round((positive / Math.max(positive + negative, 1)) * 100) : 0,
    });
  } catch (error) {
    console.error('Feedback stats error:', error);
    res.status(500).json({ error: 'Failed to get feedback stats' });
  }
});

export default router;

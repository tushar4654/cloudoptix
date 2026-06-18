/**
 * Intent Classifier
 * Classifies user queries to route them through the optimal sub-pipeline.
 * Uses model router (4-provider failover) for LLM classification.
 */

import { completeChat } from './modelRouter';
export type QueryIntent =
  | 'cost_query'      // "How much am I spending on RDS?"
  | 'optimization'    // "How can I reduce EC2 costs?"
  | 'comparison'      // "Compare S3 vs GCS pricing"
  | 'architecture'    // "Should I use Lambda or ECS?"
  | 'general_cloud'   // "What is a Reserved Instance?"
  | 'greeting'        // "Hello", "Hi there"
  | 'off_topic';      // "What's the weather?"

export interface ClassificationResult {
  intent: QueryIntent;
  confidence: number;
  entities: {
    providers?: string[];
    services?: string[];
    metrics?: string[];
  };
}


// Cache for identical queries
const classificationCache = new Map<string, { result: ClassificationResult; timestamp: number }>();
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

/**
 * Classify a user query into an intent category.
 */
export async function classifyIntent(query: string): Promise<ClassificationResult> {
  const normalized = query.toLowerCase().trim();

  // Check cache
  const cacheKey = normalized.slice(0, 200);
  const cached = classificationCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.result;
  }

  // Fast rule-based classification for obvious patterns
  const ruleResult = ruleBasedClassification(normalized);
  if (ruleResult && ruleResult.confidence >= 0.9) {
    classificationCache.set(cacheKey, { result: ruleResult, timestamp: Date.now() });
    return ruleResult;
  }

  // LLM-based classification for ambiguous queries
  try {
    const result_response = await completeChat({
      messages: [
        {
          role: 'system',
          content: `Classify the user's cloud-related query. Respond ONLY with JSON, no markdown.

Categories:
- cost_query: Questions about current spending, bills, charges
- optimization: Requests to reduce costs, find savings, improve efficiency
- comparison: Comparing services, providers, pricing tiers
- architecture: Questions about which service/pattern to use
- general_cloud: General cloud knowledge questions
- greeting: Greetings, small talk
- off_topic: Non-cloud topics

Extract entities: providers (aws/gcp/azure), services (EC2/S3/RDS/etc), metrics (cpu/memory/cost).

Examples:
"How much am I spending on EC2?" → {"intent":"cost_query","confidence":0.95,"entities":{"providers":["aws"],"services":["EC2"]}}
"Optimize my database costs" → {"intent":"optimization","confidence":0.9,"entities":{"services":["database"]}}
"S3 vs Cloud Storage pricing" → {"intent":"comparison","confidence":0.95,"entities":{"providers":["aws","gcp"],"services":["S3","Cloud Storage"]}}`,
        },
        { role: 'user', content: query },
      ],
      maxTokens: 200,
      temperature: 0,
    });

    let content = result_response.content;
    content = content.replace(/<reasoning>[\s\S]*?<\/reasoning>/g, '').trim();
    content = content.replace(/```(?:json)?\s*/g, '').replace(/\s*```/g, '').trim();

    const result: ClassificationResult = JSON.parse(content);

    // Validate
    const validIntents: QueryIntent[] = ['cost_query', 'optimization', 'comparison', 'architecture', 'general_cloud', 'greeting', 'off_topic'];
    if (!validIntents.includes(result.intent)) {
      result.intent = 'general_cloud';
    }

    classificationCache.set(cacheKey, { result, timestamp: Date.now() });
    return result;
  } catch (error: any) {
    console.error('[IntentClassifier] Error:', error.message);
    return ruleResult || { intent: 'general_cloud', confidence: 0.5, entities: {} };
  }
}

/**
 * Fast rule-based classification for obvious patterns.
 */
function ruleBasedClassification(query: string): ClassificationResult | null {
  const providers: string[] = [];
  const services: string[] = [];

  // Detect providers
  if (/\baws\b|amazon/.test(query)) providers.push('aws');
  if (/\bgcp\b|google cloud/.test(query)) providers.push('gcp');
  if (/\bazure\b|microsoft/.test(query)) providers.push('azure');

  // Detect services
  const servicePatterns: Record<string, RegExp> = {
    EC2: /\bec2\b|elastic compute/,
    RDS: /\brds\b|aurora|relational database/,
    S3: /\bs3\b|simple storage/,
    Lambda: /\blambda\b|serverless function/,
    EBS: /\bebs\b|elastic block/,
    EKS: /\beks\b/,
    'Compute Engine': /\bcompute engine\b|gce\b/,
    'Cloud SQL': /\bcloud sql\b/,
    'Cloud Storage': /\bcloud storage\b|gcs\b/,
    'Virtual Machines': /\bazure vm\b|virtual machine/,
    'SQL Database': /\bazure sql\b|sql database/,
    'Blob Storage': /\bblob storage\b/,
    Kubernetes: /\bkubernetes\b|\bk8s\b|\beks\b|\bgke\b|\baks\b/,
  };

  for (const [name, pattern] of Object.entries(servicePatterns)) {
    if (pattern.test(query)) services.push(name);
  }

  // Greetings
  if (/^(hi|hello|hey|greetings|good morning|good evening|howdy|sup)\b/.test(query)) {
    return { intent: 'greeting', confidence: 0.95, entities: {} };
  }

  // Cost queries
  if (/how much|spending|spend|cost|bill|charge|expense|invoice|pay|budget/.test(query) && !(/reduce|save|optim|lower|cut/).test(query)) {
    return { intent: 'cost_query', confidence: 0.9, entities: { providers, services } };
  }

  // Optimization
  if (/optim|reduce|save|lower|cut cost|rightsize|right-size|savings|cheaper|minimize|decrease spend/.test(query)) {
    return { intent: 'optimization', confidence: 0.9, entities: { providers, services } };
  }

  // Comparison
  if (/compare|vs\.?|versus|difference between|which is (better|cheaper)/.test(query)) {
    return { intent: 'comparison', confidence: 0.9, entities: { providers, services } };
  }

  // Architecture
  if (/should i use|which (service|approach)|best (practice|way)|architecture|migrate|pattern/.test(query)) {
    return { intent: 'architecture', confidence: 0.85, entities: { providers, services } };
  }

  // If we found cloud entities, it's at least general_cloud
  if (providers.length > 0 || services.length > 0) {
    return { intent: 'general_cloud', confidence: 0.7, entities: { providers, services } };
  }

  return null; // Ambiguous — let LLM classify
}

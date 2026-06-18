/**
 * Query Transformer Service
 * Implements advanced query processing techniques:
 * 1. HyDE (Hypothetical Document Embeddings) — generates a hypothetical answer,
 *    then embeds THAT for better semantic retrieval
 * 2. Query Decomposition — breaks complex queries into sub-queries
 * 3. Query Expansion — adds domain-specific synonyms and context
 */

import { QueryIntent, ClassificationResult } from './intentClassifier';
import { completeChat } from './modelRouter';

// Cache for transformed queries
const transformCache = new Map<string, { result: TransformResult; timestamp: number }>();
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

export interface TransformResult {
  originalQuery: string;
  transformedQueries: string[];
  hydeDocument?: string;
  strategy: 'hyde' | 'decomposition' | 'expansion' | 'passthrough';
}

/**
 * Transform a user query based on its intent for better retrieval.
 */
export async function transformQuery(
  query: string,
  classification: ClassificationResult
): Promise<TransformResult> {
  // Check cache
  const cacheKey = query.toLowerCase().trim().slice(0, 200);
  const cached = transformCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.result;
  }

  let result: TransformResult;

  switch (classification.intent) {
    case 'optimization':
    case 'cost_query':
      // Use HyDE: Generate a hypothetical answer, embed that
      result = await generateHyDE(query, classification);
      break;

    case 'comparison':
      // Decompose into sub-queries (one per compared item)
      result = await decomposeComparison(query, classification);
      break;

    case 'architecture':
      // Expand with domain-specific terms
      result = expandArchitectureQuery(query, classification);
      break;

    case 'general_cloud':
      // Expand with synonyms
      result = expandGeneralQuery(query, classification);
      break;

    default:
      // Passthrough for greetings, off-topic
      result = {
        originalQuery: query,
        transformedQueries: [query],
        strategy: 'passthrough',
      };
  }

  transformCache.set(cacheKey, { result, timestamp: Date.now() });
  return result;
}

/**
 * HyDE: Generate a hypothetical document that would answer the query.
 * Embedding this document gets much better vector retrieval than the raw query.
 */
async function generateHyDE(
  query: string,
  classification: ClassificationResult
): Promise<TransformResult> {
  try {
    const providerHint = classification.entities.providers?.join(', ') || 'cloud';
    const serviceHint = classification.entities.services?.join(', ') || 'services';

    const result = await completeChat({
      messages: [
        {
          role: 'system',
          content: `You are a cloud pricing knowledge base. Write a concise document (150-200 words) that would answer this question with SPECIFIC pricing data, instance types, and savings percentages. Include dollar amounts. Do not hedge — be precise even if you have to estimate. Focus on ${providerHint} ${serviceHint}.`,
        },
        { role: 'user', content: query },
      ],
      maxTokens: 300,
      temperature: 0.3,
    });

    let hydeDoc = result.content;
    hydeDoc = hydeDoc.replace(/<reasoning>[\s\S]*?<\/reasoning>/g, '').trim();

    if (hydeDoc.length < 50) {
      return {
        originalQuery: query,
        transformedQueries: [query],
        strategy: 'passthrough',
      };
    }

    console.log(`[QueryTransform] HyDE generated ${hydeDoc.length} chars`);

    return {
      originalQuery: query,
      transformedQueries: [hydeDoc, query], // Search with both HyDE doc and original query
      hydeDocument: hydeDoc,
      strategy: 'hyde',
    };
  } catch (error: any) {
    console.error('[QueryTransform] HyDE error:', error.message);
    return {
      originalQuery: query,
      transformedQueries: [query],
      strategy: 'passthrough',
    };
  }
}

/**
 * Decompose comparison queries into sub-queries.
 * "Compare S3 vs GCS pricing" → ["AWS S3 storage pricing", "GCP Cloud Storage pricing"]
 */
async function decomposeComparison(
  query: string,
  classification: ClassificationResult
): Promise<TransformResult> {
  const providers = classification.entities.providers || [];
  const services = classification.entities.services || [];

  // If we have detected entities, create targeted sub-queries
  if (services.length >= 1) {
    const subQueries = services.map(svc => {
      const provider = providers.find(p =>
        (p === 'aws' && /ec2|s3|rds|lambda|ebs|eks|elasti/i.test(svc)) ||
        (p === 'gcp' && /compute|cloud sql|cloud storage|gke|bigquery/i.test(svc)) ||
        (p === 'azure' && /vm|blob|sql database|aks|function/i.test(svc))
      );
      return `${provider?.toUpperCase() || ''} ${svc} pricing cost optimization`.trim();
    });

    // Add the original query too for context
    subQueries.push(query);

    return {
      originalQuery: query,
      transformedQueries: subQueries,
      strategy: 'decomposition',
    };
  }

  // If we have multiple providers, decompose by provider
  if (providers.length >= 2) {
    const subQueries = providers.map(p => `${p.toUpperCase()} ${query}`);
    return {
      originalQuery: query,
      transformedQueries: subQueries,
      strategy: 'decomposition',
    };
  }

  // Fallback: use original query with expansion
  return expandGeneralQuery(query, classification);
}

/**
 * Expand architecture queries with domain terms.
 */
function expandArchitectureQuery(
  query: string,
  classification: ClassificationResult
): TransformResult {
  const baseQueries = [query];

  // Add pattern-specific expansions
  if (/lambda|serverless|function/i.test(query)) {
    baseQueries.push('container vs serverless cost comparison architecture');
  }
  if (/database|rds|sql|aurora/i.test(query)) {
    baseQueries.push('database cost optimization patterns caching read replica');
  }
  if (/kubernetes|k8s|eks|gke|aks/i.test(query)) {
    baseQueries.push('kubernetes cost optimization pod rightsizing autoscaling');
  }
  if (/reserved|savings|commit/i.test(query)) {
    baseQueries.push('reserved instance committed use discount savings plan comparison');
  }

  return {
    originalQuery: query,
    transformedQueries: baseQueries.slice(0, 3),
    strategy: 'expansion',
  };
}

/**
 * Expand general queries with synonyms.
 */
function expandGeneralQuery(
  query: string,
  classification: ClassificationResult
): TransformResult {
  const baseQueries = [query];

  // Add provider + service context if detected
  const providers = classification.entities.providers || [];
  const services = classification.entities.services || [];

  if (services.length > 0) {
    baseQueries.push(`${providers[0]?.toUpperCase() || ''} ${services.join(' ')} pricing cost`.trim());
  }

  return {
    originalQuery: query,
    transformedQueries: baseQueries,
    strategy: 'expansion',
  };
}

/**
 * Clear the transform cache.
 */
export function clearTransformCache(): void {
  transformCache.clear();
}

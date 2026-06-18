/**
 * Embedding Service
 * Uses OpenAI text-embedding-3-small via OpenRouter for generating vector embeddings.
 * Cost: ~$0.02 per 1M tokens (extremely cheap).
 */

// In-memory embedding cache to avoid re-embedding identical queries
const embeddingCache = new Map<string, { embedding: number[]; timestamp: number }>();
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

const EMBEDDING_MODEL = 'text-embedding-3-small';
const EMBEDDING_DIMENSIONS = 1536;
const OPENAI_EMBEDDINGS_URL = 'https://api.openai.com/v1/embeddings';

/**
 * Generate a single text embedding using OpenAI's text-embedding-3-small model.
 * Falls back to a deterministic hash-based embedding if no API key is available.
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  // Check cache first
  const cacheKey = text.trim().toLowerCase().slice(0, 500);
  const cached = embeddingCache.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp) < CACHE_TTL_MS) {
    return cached.embedding;
  }

  const apiKey = process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    console.warn('[Embeddings] No API key configured, using deterministic hash embeddings');
    return generateHashEmbedding(text);
  }

  try {
    // Try OpenAI direct first (better embedding quality)
    const isOpenAI = !!process.env.OPENAI_API_KEY;
    const url = isOpenAI
      ? OPENAI_EMBEDDINGS_URL
      : 'https://openrouter.ai/api/v1/embeddings';

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(isOpenAI ? {} : {
          'HTTP-Referer': 'https://cloudoptix.io',
          'X-Title': 'CloudOptix',
        }),
      },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        input: text.slice(0, 8000), // Max ~8k tokens for embedding
        dimensions: EMBEDDING_DIMENSIONS,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`[Embeddings] API error: ${response.status}`, errorBody);
      // Fallback to hash embedding
      return generateHashEmbedding(text);
    }

    const data: any = await response.json();
    const embedding = data.data?.[0]?.embedding;

    if (!embedding || !Array.isArray(embedding)) {
      console.error('[Embeddings] Invalid response format');
      return generateHashEmbedding(text);
    }

    // Cache the result
    embeddingCache.set(cacheKey, { embedding, timestamp: Date.now() });

    return embedding;
  } catch (error) {
    console.error('[Embeddings] Error generating embedding:', error);
    return generateHashEmbedding(text);
  }
}

/**
 * Generate embeddings for multiple texts in batch.
 * Uses parallel requests with a concurrency limit.
 */
export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const BATCH_SIZE = 20; // Process 20 at a time
  const results: number[][] = [];

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map(text => generateEmbedding(text))
    );
    results.push(...batchResults);

    // Rate limiting: wait 200ms between batches
    if (i + BATCH_SIZE < texts.length) {
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }

  return results;
}

/**
 * Deterministic hash-based embedding fallback.
 * Generates a consistent 1536-dimensional vector from text content.
 * NOT semantically meaningful, but allows the system to function without an API key.
 */
function generateHashEmbedding(text: string): number[] {
  const normalized = text.trim().toLowerCase();
  const embedding = new Array(EMBEDDING_DIMENSIONS).fill(0);

  // Use multiple hash seeds for better distribution
  for (let i = 0; i < normalized.length; i++) {
    const charCode = normalized.charCodeAt(i);
    for (let dim = 0; dim < EMBEDDING_DIMENSIONS; dim++) {
      // Deterministic pseudo-random contribution
      const hash = ((charCode * 31 + dim * 17 + i * 13) * 2654435761) >>> 0;
      embedding[dim] += (hash % 1000 - 500) / 5000;
    }
  }

  // Normalize to unit vector
  const magnitude = Math.sqrt(embedding.reduce((sum: number, val: number) => sum + val * val, 0));
  if (magnitude > 0) {
    for (let i = 0; i < EMBEDDING_DIMENSIONS; i++) {
      embedding[i] /= magnitude;
    }
  }

  return embedding;
}

/**
 * Compute cosine similarity between two vectors.
 * Used as fallback when MongoDB $vectorSearch is unavailable.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  return denominator === 0 ? 0 : dotProduct / denominator;
}

/**
 * Clear the embedding cache (useful for testing)
 */
export function clearEmbeddingCache(): void {
  embeddingCache.clear();
}

export { EMBEDDING_DIMENSIONS };

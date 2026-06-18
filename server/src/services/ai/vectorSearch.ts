/**
 * Hybrid Search Service (v2)
 * Production-grade search pipeline combining:
 * 1. MongoDB Atlas Vector Search ($vectorSearch) — semantic similarity
 * 2. MongoDB Atlas Full-Text Search ($search) — BM25 keyword matching
 * 3. Reciprocal Rank Fusion (RRF) — merges both result sets
 * 4. Cross-Encoder Reranking — precision filtering
 *
 * Falls back gracefully:
 * - If $vectorSearch unavailable → in-app cosine similarity
 * - If $search unavailable → skip BM25
 * - If reranker fails → use RRF scores directly
 */

import KnowledgeDocument, { IKnowledgeDocument } from '../../models/KnowledgeDocument';
import { generateEmbedding, cosineSimilarity } from './embeddings';
import { rerank } from './reranker';

export interface SearchResult {
  document: IKnowledgeDocument;
  score: number;
  source?: 'vector' | 'text' | 'hybrid';
}

export interface SearchOptions {
  provider?: 'aws' | 'gcp' | 'azure' | 'general';
  category?: 'pricing' | 'best-practice' | 'architecture' | 'benchmark';
  service?: string;
  limit?: number;
  minScore?: number;
  skipRerank?: boolean;
}

// Track capability availability (tested once on startup)
let vectorSearchAvailable: boolean | null = null;
let textSearchAvailable: boolean | null = null;

// Search result cache (L2)
const searchCache = new Map<string, { results: SearchResult[]; timestamp: number }>();
const SEARCH_CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const MAX_CACHE_ENTRIES = 500;

/**
 * Main entry point: Hybrid search with reranking.
 */
export async function searchKnowledgeBase(
  query: string,
  options: SearchOptions = {}
): Promise<SearchResult[]> {
  const {
    provider,
    category,
    service,
    limit = 5,
    minScore = 0.15,
    skipRerank = false,
  } = options;

  const startTime = Date.now();

  // Check cache
  const cacheKey = `search:${query.toLowerCase().trim().slice(0, 200)}:${provider || ''}:${category || ''}:${service || ''}:${limit}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < SEARCH_CACHE_TTL) {
    console.log(`[Search] Cache hit (${Date.now() - startTime}ms)`);
    return cached.results;
  }

  // Generate query embedding for vector search
  const queryEmbedding = await generateEmbedding(query);

  // Run vector search and text search in parallel
  const [vectorResults, textResults] = await Promise.all([
    runVectorSearch(queryEmbedding, { provider, category, service, limit: limit * 3 }),
    runTextSearch(query, { provider, category, service, limit: limit * 3 }),
  ]);

  console.log(`[Search] Vector: ${vectorResults.length} results, Text: ${textResults.length} results`);

  // Merge with Reciprocal Rank Fusion
  let merged: SearchResult[];
  if (vectorResults.length > 0 && textResults.length > 0) {
    merged = reciprocalRankFusion(vectorResults, textResults, limit * 2);
  } else if (vectorResults.length > 0) {
    merged = vectorResults.slice(0, limit * 2);
  } else if (textResults.length > 0) {
    merged = textResults.slice(0, limit * 2);
  } else {
    return [];
  }

  // Filter by minimum score
  merged = merged.filter(r => r.score >= minScore);

  // Rerank for precision (unless skipped or too few results)
  let finalResults: SearchResult[];
  if (!skipRerank && merged.length > limit) {
    finalResults = await rerank(query, merged, limit);
  } else {
    finalResults = merged.slice(0, limit);
  }

  const elapsed = Date.now() - startTime;
  console.log(`[Search] Hybrid search complete: ${finalResults.length} results in ${elapsed}ms`);

  // Cache results
  if (searchCache.size >= MAX_CACHE_ENTRIES) {
    // Evict oldest entry
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey) searchCache.delete(oldestKey);
  }
  searchCache.set(cacheKey, { results: finalResults, timestamp: Date.now() });

  return finalResults;
}

/**
 * MongoDB Atlas Vector Search using $vectorSearch aggregation.
 */
async function runVectorSearch(
  queryVector: number[],
  options: { provider?: string; category?: string; service?: string; limit: number }
): Promise<SearchResult[]> {
  // Try Atlas $vectorSearch first
  if (vectorSearchAvailable !== false) {
    try {
      const filter: any = {};
      if (options.provider) filter.provider = options.provider;
      if (options.category) filter.category = options.category;
      if (options.service) filter['metadata.service'] = options.service;

      const pipeline: any[] = [
        {
          $vectorSearch: {
            index: 'knowledge_vector_index',
            path: 'embedding',
            queryVector,
            numCandidates: options.limit * 10,
            limit: options.limit,
            ...(Object.keys(filter).length > 0 ? { filter } : {}),
          },
        },
        {
          $addFields: {
            score: { $meta: 'vectorSearchScore' },
          },
        },
        {
          $project: {
            embedding: 0,
          },
        },
      ];

      const results = await KnowledgeDocument.aggregate(pipeline);
      if (results.length > 0) {
        vectorSearchAvailable = true;
        return results.map((doc: any) => ({
          document: doc,
          score: doc.score || 0,
          source: 'vector' as const,
        }));
      }
    } catch (error: any) {
      if (
        error.codeName === 'InvalidPipelineOperator' ||
        error.message?.includes('$vectorSearch') ||
        error.message?.includes('knowledge_vector_index') ||
        error.code === 40324
      ) {
        console.log('[Search] Atlas $vectorSearch not available, using cosine fallback');
        vectorSearchAvailable = false;
      } else {
        console.error('[Search] Atlas vector search error:', error.message);
      }
    }
  }

  // Fallback: in-app cosine similarity
  return cosineFallbackSearch(queryVector, options);
}

/**
 * MongoDB Atlas Full-Text Search using $search (BM25).
 */
async function runTextSearch(
  query: string,
  options: { provider?: string; category?: string; service?: string; limit: number }
): Promise<SearchResult[]> {
  if (textSearchAvailable === false) return [];

  try {
    const mustClauses: any[] = [
      {
        text: {
          query,
          path: ['title', 'content'],
          fuzzy: { maxEdits: 1 },
        },
      },
    ];

    // Add filters
    if (options.provider) {
      mustClauses.push({
        text: { query: options.provider, path: 'provider' },
      });
    }

    const pipeline: any[] = [
      {
        $search: {
          index: 'knowledge_text_index',
          compound: {
            must: mustClauses,
          },
        },
      },
      {
        $addFields: {
          score: { $meta: 'searchScore' },
        },
      },
      {
        $project: {
          embedding: 0,
        },
      },
      { $limit: options.limit },
    ];

    const results = await KnowledgeDocument.aggregate(pipeline);
    if (results.length > 0) {
      textSearchAvailable = true;

      // Normalize BM25 scores to 0-1 range
      const maxScore = Math.max(...results.map((r: any) => r.score), 1);
      return results.map((doc: any) => ({
        document: doc,
        score: doc.score / maxScore,
        source: 'text' as const,
      }));
    }

    return [];
  } catch (error: any) {
    if (
      error.message?.includes('$search') ||
      error.message?.includes('knowledge_text_index') ||
      error.codeName === 'InvalidPipelineOperator'
    ) {
      console.log('[Search] Atlas $search not available, skipping BM25');
      textSearchAvailable = false;
    } else {
      console.error('[Search] Text search error:', error.message);
    }
    return [];
  }
}

/**
 * Reciprocal Rank Fusion (RRF)
 * Merges two ranked lists using RRF scores: score = Σ 1/(k + rank)
 * Standard k=60 from the RRF paper.
 */
function reciprocalRankFusion(
  vectorResults: SearchResult[],
  textResults: SearchResult[],
  limit: number,
  k: number = 60
): SearchResult[] {
  const docScores = new Map<string, { doc: SearchResult; rrfScore: number }>();

  // Score vector results
  vectorResults.forEach((result, rank) => {
    const id = getDocId(result);
    const existing = docScores.get(id);
    const rrfScore = 1 / (k + rank + 1);
    if (existing) {
      existing.rrfScore += rrfScore;
    } else {
      docScores.set(id, { doc: result, rrfScore });
    }
  });

  // Score text results
  textResults.forEach((result, rank) => {
    const id = getDocId(result);
    const existing = docScores.get(id);
    const rrfScore = 1 / (k + rank + 1);
    if (existing) {
      existing.rrfScore += rrfScore;
      existing.doc.source = 'hybrid';
    } else {
      docScores.set(id, { doc: { ...result, source: 'text' }, rrfScore });
    }
  });

  // Sort by RRF score and return
  return Array.from(docScores.values())
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .slice(0, limit)
    .map(entry => ({
      document: entry.doc.document,
      score: entry.rrfScore,
      source: entry.doc.source,
    }));
}

/**
 * Fallback: In-app cosine similarity search.
 */
async function cosineFallbackSearch(
  queryEmbedding: number[],
  options: { provider?: string; category?: string; service?: string; limit: number }
): Promise<SearchResult[]> {
  const filter: any = {};
  if (options.provider) filter.provider = options.provider;
  if (options.category) filter.category = options.category;
  if (options.service) filter['metadata.service'] = options.service;

  const documents = await KnowledgeDocument.find(filter)
    .select('+embedding')
    .lean();

  if (documents.length === 0) return [];

  const scored: SearchResult[] = documents
    .filter(doc => doc.embedding && doc.embedding.length > 0)
    .map(doc => ({
      document: doc as unknown as IKnowledgeDocument,
      score: cosineSimilarity(queryEmbedding, doc.embedding),
      source: 'vector' as const,
    }));

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, options.limit);
}

/**
 * Get a unique identifier for a document (for deduplication in RRF).
 */
function getDocId(result: SearchResult): string {
  return (result.document as any)._id?.toString() || result.document.title;
}

/**
 * Multi-query search: search with multiple queries and merge.
 */
export async function multiQuerySearch(
  queries: string[],
  options: SearchOptions = {}
): Promise<SearchResult[]> {
  const allResults: SearchResult[] = [];
  const seenIds = new Set<string>();

  for (const query of queries) {
    const results = await searchKnowledgeBase(query, {
      ...options,
      limit: 3,
      skipRerank: true, // Skip per-query reranking; rerank the merged set
    });
    for (const result of results) {
      const docId = getDocId(result);
      if (!seenIds.has(docId)) {
        seenIds.add(docId);
        allResults.push(result);
      }
    }
  }

  allResults.sort((a, b) => b.score - a.score);
  return allResults.slice(0, options.limit || 8);
}

/**
 * Knowledge base statistics.
 */
export async function getKnowledgeBaseStats(): Promise<{
  totalDocuments: number;
  byProvider: Record<string, number>;
  byCategory: Record<string, number>;
  searchCapabilities: {
    vectorSearch: boolean | null;
    textSearch: boolean | null;
    reranking: boolean;
  };
}> {
  const [total, byProvider, byCategory] = await Promise.all([
    KnowledgeDocument.countDocuments(),
    KnowledgeDocument.aggregate([
      { $group: { _id: '$provider', count: { $sum: 1 } } },
    ]),
    KnowledgeDocument.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
  ]);

  return {
    totalDocuments: total,
    byProvider: Object.fromEntries(byProvider.map((p: any) => [p._id, p.count])),
    byCategory: Object.fromEntries(byCategory.map((c: any) => [c._id, c.count])),
    searchCapabilities: {
      vectorSearch: vectorSearchAvailable,
      textSearch: textSearchAvailable,
      reranking: !!process.env.OPENROUTER_API_KEY,
    },
  };
}

/**
 * Clear search cache.
 */
export function clearSearchCache(): void {
  searchCache.clear();
}

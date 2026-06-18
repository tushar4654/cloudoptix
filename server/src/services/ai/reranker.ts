/**
 * Cross-Encoder Reranker Service
 * Reranks retrieved documents using an LLM-based relevance scorer.
 * Uses the model router (4-provider failover) for cost-effective, high-quality reranking.
 */

import { SearchResult } from './vectorSearch';
import { completeChat } from './modelRouter';

// Cache for reranked results
const rerankerCache = new Map<string, { results: SearchResult[]; timestamp: number }>();
const RERANK_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Rerank search results using LLM-based relevance scoring.
 * Takes top-K candidates and returns the most relevant top-N.
 */
export async function rerank(
  query: string,
  candidates: SearchResult[],
  topN: number = 5
): Promise<SearchResult[]> {
  if (candidates.length <= topN) return candidates;

  // Check cache
  const cacheKey = `${query.toLowerCase().trim().slice(0, 200)}:${candidates.map(c => c.document.title).join(',')}`;
  const cached = rerankerCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < RERANK_CACHE_TTL) {
    return cached.results;
  }

  try {
    // Build the reranking prompt
    const docsForScoring = candidates.slice(0, 20).map((c, i) => ({
      id: i,
      title: c.document.title,
      snippet: c.document.content.slice(0, 300),
    }));

    const prompt = `You are a relevance scoring engine. Score each document's relevance to the query on a scale of 0-10.

Query: "${query}"

Documents:
${docsForScoring.map(d => `[${d.id}] ${d.title}: ${d.snippet}`).join('\n\n')}

Return ONLY a JSON array of objects with "id" and "score" fields, sorted by score descending. No explanation, no markdown.
Example: [{"id":2,"score":9},{"id":0,"score":7},{"id":1,"score":3}]`;

    const result = await completeChat({
      messages: [{ role: 'user', content: prompt }],
      maxTokens: 512,
      temperature: 0,
    });

    let content = result.content;
    // Strip reasoning tags and markdown fences
    content = content.replace(/<reasoning>[\s\S]*?<\/reasoning>/g, '').trim();
    content = content.replace(/```(?:json)?\s*/g, '').replace(/\s*```/g, '').trim();

    const scores: Array<{ id: number; score: number }> = JSON.parse(content);

    // Map scores back to candidates
    const reranked: SearchResult[] = scores
      .filter(s => s.id >= 0 && s.id < candidates.length && s.score > 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, topN)
      .map(s => ({
        document: candidates[s.id].document,
        score: s.score / 10, // Normalize to 0-1
      }));

    // Cache the result
    rerankerCache.set(cacheKey, { results: reranked, timestamp: Date.now() });

    console.log(`[Reranker] Reranked ${candidates.length} → ${reranked.length} documents`);
    return reranked.length > 0 ? reranked : candidates.slice(0, topN);
  } catch (error: any) {
    console.error('[Reranker] Error:', error.message);
    return candidates.slice(0, topN);
  }
}

/**
 * Clear the reranker cache
 */
export function clearRerankerCache(): void {
  rerankerCache.clear();
}

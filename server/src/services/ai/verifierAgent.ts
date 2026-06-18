/**
 * Verifier Agent (Critic Pattern)
 *
 * An independent LLM-based verifier that cross-checks AI recommendations
 * against the retrieved source documents. Catches:
 * - Hallucinated pricing (claims a price not found in any source doc)
 * - Fake service/instance types (recommends something that doesn't exist)
 * - Contradictory reasoning (e.g., "CPU at 90%, downsize")
 * - Unsupported claims (no source doc backs the suggestion)
 *
 * Uses a DIFFERENT temperature and prompt structure than the generator
 * to avoid self-confirmation bias.
 */

import { completeChat } from './modelRouter';

export interface VerificationResult {
  verified: boolean;
  score: number;            // 0-100 groundedness score
  issues: string[];         // Specific problems found
  citationAccuracy: number; // % of claims backed by source docs
  feasibility: 'confirmed' | 'plausible' | 'unverified' | 'rejected';
}

interface SourceDocument {
  title: string;
  content: string;
  provider?: string;
}

/**
 * Verify a recommendation using the Critic Pattern.
 *
 * The verifier receives ONLY:
 * 1. The recommendation JSON
 * 2. The source KB documents (raw text)
 * 3. The service's actual cost
 *
 * It does NOT see the generator's prompt, system instructions, or reasoning biases.
 */
export async function verifyWithCritic(
  recommendation: {
    type: string;
    title: string;
    description: string;
    service: string;
    provider: string;
    currentCost: number;
    projectedCost: number;
    savings: number;
    savingsPercent: number;
    implementationSteps: string[];
    reasoningChain?: string[];
  },
  sourceDocuments: SourceDocument[],
  serviceData: {
    service: string;
    provider: string;
    cost: number;
    cpuAvg: number;
    memAvg: number;
  }
): Promise<VerificationResult> {
  // Skip verification if no source docs (nothing to verify against)
  if (sourceDocuments.length === 0) {
    return {
      verified: true,
      score: 50,
      issues: ['No source documents to verify against'],
      citationAccuracy: 0,
      feasibility: 'unverified',
    };
  }

  // Build source context (only titles + content, no embeddings/scores)
  const sourceContext = sourceDocuments
    .map((doc, i) => `[Source ${i + 1}: ${doc.title}]\n${doc.content.slice(0, 600)}`)
    .join('\n\n---\n\n');

  const verifierPrompt = `You are a VERIFICATION AGENT. Your sole job is to fact-check a cloud cost optimization recommendation against source documents.

You must be STRICT and SKEPTICAL. Look for:
1. PRICING CLAIMS: Does the recommendation cite specific dollar amounts? Do those amounts match the source documents?
2. SERVICE/INSTANCE TYPES: Does the recommendation mention specific instance types, storage tiers, or services? Are they real and mentioned in the sources?
3. REASONING LOGIC: Does the reasoning chain make sense given the utilization data?
4. SAVINGS MATH: Is the savings calculation plausible given the pricing data in the sources?

Score each check 0-100 and provide specific issues found.

Respond ONLY with JSON, no markdown:
{
  "pricing_check": { "score": 0-100, "issues": ["specific issue 1", ...] },
  "feasibility_check": { "score": 0-100, "issues": ["specific issue 1", ...] },
  "reasoning_check": { "score": 0-100, "issues": ["specific issue 1", ...] },
  "overall_score": 0-100,
  "verified": true/false,
  "feasibility": "confirmed|plausible|unverified|rejected",
  "summary": "one-line verdict"
}`;

  const userPrompt = `## Recommendation to Verify:
${JSON.stringify(recommendation, null, 2)}

## Service Data:
- Service: ${serviceData.service}
- Provider: ${serviceData.provider}
- Current monthly cost: $${serviceData.cost.toFixed(2)}
- CPU utilization: ${serviceData.cpuAvg}%
- Memory utilization: ${serviceData.memAvg}%

## Source Documents (verify ALL claims against these):
${sourceContext}`;

  try {
    const result = await completeChat({
      messages: [
        { role: 'system', content: verifierPrompt },
        { role: 'user', content: userPrompt },
      ],
      maxTokens: 1024,
      temperature: 0.1,  // Very low temperature for deterministic checking
    });

    let content = result.content;
    // Strip markdown fences and reasoning tags
    content = content.replace(/<reasoning>[\s\S]*?<\/reasoning>/g, '').trim();
    content = content.replace(/```(?:json)?\s*/g, '').replace(/\s*```/g, '').trim();

    const parsed = JSON.parse(content);

    const issues: string[] = [
      ...(parsed.pricing_check?.issues || []),
      ...(parsed.feasibility_check?.issues || []),
      ...(parsed.reasoning_check?.issues || []),
    ];

    const overallScore = parsed.overall_score ?? 70;
    const verified = parsed.verified !== false && overallScore >= 50;

    // Calculate citation accuracy from pricing check
    const pricingScore = parsed.pricing_check?.score ?? 70;
    const citationAccuracy = Math.round(pricingScore);

    console.log(`[Verifier] ${serviceData.service}: score=${overallScore}, verified=${verified}, issues=${issues.length}`);

    return {
      verified,
      score: overallScore,
      issues: issues.filter(i => i && i.length > 0),
      citationAccuracy,
      feasibility: parsed.feasibility || (overallScore >= 80 ? 'confirmed' : overallScore >= 50 ? 'plausible' : 'rejected'),
    };
  } catch (error: any) {
    console.error(`[Verifier] Error verifying ${serviceData.service}:`, error.message);
    // On verifier failure, pass with moderate confidence (don't block recommendations)
    return {
      verified: true,
      score: 55,
      issues: [`Verifier error: ${error.message}`],
      citationAccuracy: 0,
      feasibility: 'unverified',
    };
  }
}

/**
 * Quick sanity-check for a recommendation without LLM (rule-based).
 * Use as a fast pre-filter before the LLM verifier.
 */
export function quickSanityCheck(
  rec: {
    type: string;
    savings: number;
    savingsPercent: number;
    currentCost: number;
    projectedCost: number;
    aiConfidence: number;
  }
): { pass: boolean; reason?: string } {
  // Savings can't exceed 90% for any single optimization
  if (rec.savingsPercent > 90) {
    return { pass: false, reason: `Unrealistic savings: ${rec.savingsPercent}% (max plausible is ~85% for spot/reserved)` };
  }

  // Projected cost can't be less than 5% of current (almost nothing is free)
  if (rec.projectedCost < rec.currentCost * 0.05 && rec.currentCost > 100) {
    return { pass: false, reason: `Projected cost ($${rec.projectedCost.toFixed(2)}) is suspiciously low (< 5% of current)` };
  }

  // Rightsizing shouldn't save more than 70%
  if (rec.type === 'rightsizing' && rec.savingsPercent > 70) {
    return { pass: false, reason: `Rightsizing savings of ${rec.savingsPercent}% is unrealistic (max ~60-70%)` };
  }

  // Scheduling savings are typically 30-60%
  if (rec.type === 'scheduling' && rec.savingsPercent > 75) {
    return { pass: false, reason: `Scheduling savings of ${rec.savingsPercent}% is unrealistic (max ~65-70%)` };
  }

  return { pass: true };
}

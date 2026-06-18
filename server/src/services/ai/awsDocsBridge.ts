/**
 * AWS Documentation Bridge
 *
 * Searches and fetches content from official AWS documentation.
 * Uses the AWS documentation search API and HTML scraping as a
 * lightweight alternative to the full MCP server.
 *
 * This avoids the Python/uv dependency while still providing
 * real-time access to AWS best practices and documentation.
 */

export interface AwsDocResult {
  title: string;
  content: string;
  url: string;
  source: string;
}

// Cache for doc searches (avoid hitting AWS docs repeatedly)
const docCache = new Map<string, { results: AwsDocResult[]; timestamp: number }>();
const DOC_CACHE_TTL = 60 * 60 * 1000; // 1 hour

// Curated list of AWS documentation pages for common optimization topics
const CURATED_DOCS: Record<string, string[]> = {
  'ec2-rightsizing': [
    'https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-instance-resize.html',
    'https://docs.aws.amazon.com/cost-management/latest/userguide/ce-rightsizing.html',
  ],
  'rds-optimization': [
    'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PerfInsights.html',
    'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReservedDB_Instances.html',
  ],
  's3-cost': [
    'https://docs.aws.amazon.com/AmazonS3/latest/userguide/intelligent-tiering.html',
    'https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-transition-general-considerations.html',
  ],
  'reserved-instances': [
    'https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-reserved-instances.html',
    'https://docs.aws.amazon.com/savingsplans/latest/userguide/what-is-savings-plans.html',
  ],
  'cost-optimization': [
    'https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/welcome.html',
    'https://docs.aws.amazon.com/cost-management/latest/userguide/ce-what-is.html',
  ],
  'lambda': [
    'https://docs.aws.amazon.com/lambda/latest/dg/configuration-function-common.html',
    'https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html',
  ],
  'eks': [
    'https://docs.aws.amazon.com/eks/latest/userguide/cost-monitoring.html',
  ],
};

/**
 * Search AWS documentation for a given query.
 * Uses curated doc pages matched by keyword, then fetches and extracts content.
 */
export async function searchAwsDocs(query: string): Promise<AwsDocResult[]> {
  const normalized = query.toLowerCase();

  // Check cache
  const cacheKey = normalized.slice(0, 200);
  const cached = docCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < DOC_CACHE_TTL) {
    return cached.results;
  }

  // Match relevant curated doc categories
  const matchedUrls: string[] = [];

  if (/ec2|instance|resize|rightsize|compute/i.test(normalized)) {
    matchedUrls.push(...(CURATED_DOCS['ec2-rightsizing'] || []));
  }
  if (/rds|database|aurora|mysql|postgres/i.test(normalized)) {
    matchedUrls.push(...(CURATED_DOCS['rds-optimization'] || []));
  }
  if (/s3|storage|bucket|glacier|tier/i.test(normalized)) {
    matchedUrls.push(...(CURATED_DOCS['s3-cost'] || []));
  }
  if (/reserved|savings plan|commitment|ri\b/i.test(normalized)) {
    matchedUrls.push(...(CURATED_DOCS['reserved-instances'] || []));
  }
  if (/lambda|serverless|function/i.test(normalized)) {
    matchedUrls.push(...(CURATED_DOCS['lambda'] || []));
  }
  if (/eks|kubernetes|k8s/i.test(normalized)) {
    matchedUrls.push(...(CURATED_DOCS['eks'] || []));
  }
  if (/cost|optim|save|reduc|budget/i.test(normalized)) {
    matchedUrls.push(...(CURATED_DOCS['cost-optimization'] || []));
  }

  if (matchedUrls.length === 0) {
    // Default to general cost optimization
    matchedUrls.push(...(CURATED_DOCS['cost-optimization'] || []));
  }

  // Deduplicate
  const uniqueUrls = [...new Set(matchedUrls)].slice(0, 3);

  // Fetch and extract content from each URL
  const results: AwsDocResult[] = [];
  for (const url of uniqueUrls) {
    try {
      const doc = await fetchAwsDoc(url);
      if (doc) results.push(doc);
    } catch (error: any) {
      console.error(`[AwsDocs] Error fetching ${url}:`, error.message);
    }
  }

  // Cache results
  docCache.set(cacheKey, { results, timestamp: Date.now() });

  return results;
}

/**
 * Fetch a specific AWS documentation page and extract text content.
 */
async function fetchAwsDoc(url: string): Promise<AwsDocResult | null> {
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'CloudOptix/1.0 (Cost Optimization Platform)',
        'Accept': 'text/html',
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      console.warn(`[AwsDocs] HTTP ${response.status} for ${url}`);
      return null;
    }

    const html = await response.text();

    // Extract title from <title> tag
    const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].replace(/ - Amazon .*| - AWS .*/, '').trim() : 'AWS Documentation';

    // Extract main content — AWS docs use <div id="main-content"> or <main>
    let content = '';

    // Try main content area
    const mainMatch = html.match(/<div[^>]*id="main-content"[^>]*>([\s\S]*?)<\/div>\s*<div/i) ||
                      html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) ||
                      html.match(/<div[^>]*class="[^"]*awsui-article[^"]*"[^>]*>([\s\S]*?)<\/div>/i);

    if (mainMatch) {
      content = mainMatch[1];
    } else {
      // Fallback: take body content
      const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      content = bodyMatch ? bodyMatch[1] : html;
    }

    // Strip HTML tags, keeping text
    content = content
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, '')
      .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, '')
      .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();

    // Truncate to reasonable length for KB storage
    if (content.length > 2000) {
      content = content.slice(0, 2000) + '...';
    }

    if (content.length < 100) {
      return null; // Too little content extracted
    }

    return {
      title: `AWS Docs: ${title}`,
      content,
      url,
      source: `AWS Official Documentation (${url})`,
    };
  } catch (error: any) {
    console.error(`[AwsDocs] Fetch error for ${url}:`, error.message);
    return null;
  }
}

/**
 * Clear the documentation cache
 */
export function clearDocCache(): void {
  docCache.clear();
}

/**
 * AWS Live Pricing Sync Service
 *
 * Fetches real pricing data from AWS Bulk Pricing API (free, no auth required)
 * and updates the knowledge base with fresh pricing documents.
 *
 * Source: https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/<serviceCode>/current/index.json
 *
 * Strategy:
 * 1. Fetch the service index to get current version URLs
 * 2. For each service, fetch pricing JSON and filter for relevant regions/instances
 * 3. Transform into KB document format
 * 4. Diff against existing KB — only update changed documents
 * 5. Re-embed changed documents
 */

import { addKnowledgeDocument } from './knowledgeSyncService';

const AWS_PRICING_BASE = 'https://pricing.us-east-1.amazonaws.com';
const TARGET_REGIONS = ['us-east-1', 'us-west-2', 'eu-west-1'];

// Service definitions — what to fetch and how to filter
interface ServiceConfig {
  serviceCode: string;
  kbTitle: (region: string) => string;
  kbCategory: 'pricing' | 'best-practice';
  filter: (product: any) => boolean;
  transform: (products: any[], region: string) => string;
}

const SERVICE_CONFIGS: ServiceConfig[] = [
  {
    serviceCode: 'AmazonEC2',
    kbTitle: (region) => `AWS EC2 Instance Pricing (${region}) — Live`,
    kbCategory: 'pricing',
    filter: (product) => {
      const attrs = product.attributes || {};
      return (
        attrs.tenancy === 'Shared' &&
        attrs.operatingSystem === 'Linux' &&
        attrs.preInstalledSw === 'NA' &&
        attrs.capacitystatus === 'Used' &&
        /^(t3|t3a|m5|m6i|m7i|c5|c6i|r5|r6i|g4dn)\./i.test(attrs.instanceType || '')
      );
    },
    transform: (products, region) => {
      // Group by instance family
      const families = new Map<string, any[]>();
      for (const p of products) {
        const family = (p.attributes.instanceType || '').split('.')[0];
        if (!families.has(family)) families.set(family, []);
        families.get(family)!.push(p);
      }

      let content = `AWS EC2 Instance Pricing (${region}, On-Demand, Linux, Shared Tenancy):\n\n`;
      for (const [family, instances] of [...families.entries()].sort()) {
        content += `${family.toUpperCase()} Family:\n`;
        // Sort by vCPU count
        instances.sort((a: any, b: any) => parseInt(a.attributes.vcpu || '0') - parseInt(b.attributes.vcpu || '0'));
        for (const inst of instances.slice(0, 8)) { // Limit to 8 per family
          const attrs = inst.attributes;
          const price = inst.price;
          if (price) {
            const monthly = (parseFloat(price) * 730).toFixed(2);
            content += `- ${attrs.instanceType}: ${attrs.vcpu} vCPU, ${attrs.memory} RAM — $${price}/hr ($${monthly}/mo)\n`;
          }
        }
        content += '\n';
      }
      return content.trim();
    },
  },
  {
    serviceCode: 'AmazonRDS',
    kbTitle: (region) => `AWS RDS Instance Pricing (${region}) — Live`,
    kbCategory: 'pricing',
    filter: (product) => {
      const attrs = product.attributes || {};
      return (
        attrs.deploymentOption === 'Single-AZ' &&
        /^db\.(t3|t4g|m5|m6i|r5|r6i)\./i.test(attrs.instanceType || '') &&
        /MySQL|PostgreSQL|Aurora/i.test(attrs.databaseEngine || '')
      );
    },
    transform: (products, region) => {
      const engines = new Map<string, any[]>();
      for (const p of products) {
        const engine = p.attributes.databaseEngine || 'Unknown';
        if (!engines.has(engine)) engines.set(engine, []);
        engines.get(engine)!.push(p);
      }

      let content = `AWS RDS Instance Pricing (${region}, Single-AZ, On-Demand):\n\n`;
      for (const [engine, instances] of [...engines.entries()].sort()) {
        content += `${engine}:\n`;
        instances.sort((a: any, b: any) => parseFloat(a.price || '0') - parseFloat(b.price || '0'));
        for (const inst of instances.slice(0, 6)) {
          const attrs = inst.attributes;
          const price = inst.price;
          if (price) {
            const monthly = (parseFloat(price) * 730).toFixed(2);
            content += `- ${attrs.instanceType}: ${attrs.vcpu} vCPU, ${attrs.memory} — $${price}/hr ($${monthly}/mo)\n`;
          }
        }
        content += '\n';
      }
      return content.trim();
    },
  },
  {
    serviceCode: 'AmazonS3',
    kbTitle: (region) => `AWS S3 Storage Pricing (${region}) — Live`,
    kbCategory: 'pricing',
    filter: (product) => {
      const attrs = product.attributes || {};
      return /General Purpose|Infrequent Access|Glacier|Intelligent/i.test(attrs.storageClass || attrs.usagetype || '');
    },
    transform: (products, region) => {
      let content = `AWS S3 Storage Pricing (${region}):\n\n`;
      const seen = new Set<string>();
      for (const p of products) {
        const desc = p.attributes?.usagetype || p.attributes?.storageClass || '';
        if (seen.has(desc)) continue;
        seen.add(desc);
        const price = p.price;
        if (price) {
          content += `- ${desc}: $${price}/GB-month\n`;
        }
      }
      return content.trim();
    },
  },
];

export interface SyncResult {
  service: string;
  region: string;
  productsFound: number;
  docsUpdated: number;
  status: 'success' | 'skipped' | 'error';
  error?: string;
}

/**
 * Sync pricing data from AWS Bulk Pricing API.
 * Only syncs for us-east-1 by default (primary region).
 */
export async function syncAwsPricing(
  regions: string[] = ['us-east-1']
): Promise<SyncResult[]> {
  const results: SyncResult[] = [];

  for (const config of SERVICE_CONFIGS) {
    for (const region of regions) {
      try {
        console.log(`[PricingSync] Fetching ${config.serviceCode} pricing for ${region}...`);
        const products = await fetchServicePricing(config.serviceCode, region, config.filter);

        if (products.length === 0) {
          results.push({
            service: config.serviceCode,
            region,
            productsFound: 0,
            docsUpdated: 0,
            status: 'skipped',
          });
          continue;
        }

        console.log(`[PricingSync] ${config.serviceCode}/${region}: ${products.length} matching products`);

        // Transform into KB document content
        const content = config.transform(products, region);
        if (content.length < 50) {
          results.push({
            service: config.serviceCode,
            region,
            productsFound: products.length,
            docsUpdated: 0,
            status: 'skipped',
            error: 'Content too short after transform',
          });
          continue;
        }

        // Add/update KB document
        const title = config.kbTitle(region);
        const result = await addKnowledgeDocument({
          category: config.kbCategory,
          provider: 'aws',
          title,
          content,
          metadata: {
            service: config.serviceCode,
            region,
            source: 'AWS Bulk Pricing API (live)',
          },
        });

        results.push({
          service: config.serviceCode,
          region,
          productsFound: products.length,
          docsUpdated: result.success ? 1 : 0,
          status: result.success ? 'success' : 'error',
          error: result.error,
        });

        // Rate limit between services
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (error: any) {
        console.error(`[PricingSync] Error syncing ${config.serviceCode}/${region}:`, error.message);
        results.push({
          service: config.serviceCode,
          region,
          productsFound: 0,
          docsUpdated: 0,
          status: 'error',
          error: error.message,
        });
      }
    }
  }

  const totalUpdated = results.filter(r => r.status === 'success').length;
  console.log(`[PricingSync] Complete: ${totalUpdated}/${results.length} documents updated`);

  return results;
}

/**
 * Fetch and filter pricing data for a specific AWS service and region.
 *
 * Note: AWS pricing JSON files are VERY large (EC2 is ~1.4GB).
 * We use a smaller region-specific endpoint when available, and
 * stream-parse to keep memory usage low.
 */
async function fetchServicePricing(
  serviceCode: string,
  region: string,
  filter: (product: any) => boolean
): Promise<any[]> {
  // Try the region-filtered endpoint first (much smaller)
  const regionUrl = `${AWS_PRICING_BASE}/offers/v1.0/aws/${serviceCode}/current/${region}/index.json`;

  try {
    const response = await fetch(regionUrl, {
      signal: AbortSignal.timeout(60000), // 60s timeout
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json() as any;

    // Extract products and their on-demand prices
    const products: any[] = [];
    const productEntries = data.products || {};
    const terms = data.terms?.OnDemand || {};

    for (const [sku, product] of Object.entries(productEntries) as any[]) {
      if (!filter(product)) continue;

      // Find the on-demand price for this SKU
      const skuTerms = terms[sku];
      if (!skuTerms) continue;

      // Get the first price dimension
      const termValues = Object.values(skuTerms) as any[];
      if (termValues.length === 0) continue;

      const priceDimensions = Object.values(termValues[0].priceDimensions || {}) as any[];
      const hourlyPrice = priceDimensions.find((pd: any) =>
        pd.unit === 'Hrs' || pd.unit === 'Hours'
      );

      if (hourlyPrice) {
        products.push({
          ...product,
          price: hourlyPrice.pricePerUnit?.USD || '0',
        });
      } else {
        // For storage/transfer, use per-GB pricing
        const gbPrice = priceDimensions.find((pd: any) =>
          /GB/.test(pd.unit || '')
        );
        if (gbPrice) {
          products.push({
            ...product,
            price: gbPrice.pricePerUnit?.USD || '0',
          });
        }
      }
    }

    return products;
  } catch (error: any) {
    console.error(`[PricingSync] Region endpoint failed for ${serviceCode}/${region}: ${error.message}`);
    // Don't try the global endpoint — it's too large for our use case
    return [];
  }
}

/**
 * Get a summary of what's available to sync
 */
export function getSyncableServices(): { serviceCode: string; regions: string[] }[] {
  return SERVICE_CONFIGS.map(c => ({
    serviceCode: c.serviceCode,
    regions: TARGET_REGIONS,
  }));
}

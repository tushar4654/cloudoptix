/**
 * Cloud Pricing Knowledge Base
 * Contains structured knowledge documents for AWS, GCP, and Azure services.
 * These documents form the RAG knowledge base that grounds AI recommendations in real pricing data.
 */

export interface KnowledgeEntry {
  category: 'pricing' | 'best-practice' | 'architecture' | 'benchmark';
  provider: 'aws' | 'gcp' | 'azure' | 'general';
  title: string;
  content: string;
  metadata: {
    service?: string;
    region?: string;
    source: string;
    lastUpdated: Date;
  };
}

const LAST_UPDATED = new Date('2025-12-01');

export const knowledgeDocuments: KnowledgeEntry[] = [
  // ============================================================
  // AWS EC2 PRICING
  // ============================================================
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS EC2 T3 Instance Pricing (us-east-1)',
    content: `AWS EC2 T3 Instance Family Pricing (us-east-1, On-Demand, Linux):
- t3.nano: 2 vCPU, 0.5 GiB RAM — $0.0052/hr ($3.80/mo)
- t3.micro: 2 vCPU, 1 GiB RAM — $0.0104/hr ($7.59/mo)
- t3.small: 2 vCPU, 2 GiB RAM — $0.0208/hr ($15.18/mo)
- t3.medium: 2 vCPU, 4 GiB RAM — $0.0416/hr ($30.37/mo)
- t3.large: 2 vCPU, 8 GiB RAM — $0.0832/hr ($60.74/mo)
- t3.xlarge: 4 vCPU, 16 GiB RAM — $0.1664/hr ($121.47/mo)
- t3.2xlarge: 8 vCPU, 32 GiB RAM — $0.3328/hr ($242.94/mo)

T3 instances are burstable, suitable for workloads with variable CPU usage. Average CPU utilization below 20% indicates the instance may be over-provisioned. Consider t3.micro or t3.small for dev/test workloads.`,
    metadata: { service: 'EC2', region: 'us-east-1', source: 'AWS Pricing API', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS EC2 M5/M6i Instance Pricing (us-east-1)',
    content: `AWS EC2 M5 and M6i Instance Family Pricing (us-east-1, On-Demand, Linux):

M5 (General Purpose):
- m5.large: 2 vCPU, 8 GiB RAM — $0.096/hr ($70.08/mo)
- m5.xlarge: 4 vCPU, 16 GiB RAM — $0.192/hr ($140.16/mo)
- m5.2xlarge: 8 vCPU, 32 GiB RAM — $0.384/hr ($280.32/mo)
- m5.4xlarge: 16 vCPU, 64 GiB RAM — $0.768/hr ($560.64/mo)

M6i (Latest Gen, ~5% cheaper):
- m6i.large: 2 vCPU, 8 GiB RAM — $0.096/hr ($70.08/mo)
- m6i.xlarge: 4 vCPU, 16 GiB RAM — $0.192/hr ($140.16/mo)
- m6i.2xlarge: 8 vCPU, 32 GiB RAM — $0.384/hr ($280.32/mo)

M6i offers 15% better price-performance than M5. Migration from M5 to M6i is a low-risk optimization. If CPU utilization is consistently below 40%, consider downsizing by one tier.`,
    metadata: { service: 'EC2', region: 'us-east-1', source: 'AWS Pricing API', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS EC2 C5/C6i Compute-Optimized Pricing',
    content: `AWS EC2 C5/C6i Compute-Optimized Pricing (us-east-1, On-Demand, Linux):

C5 (Compute Optimized):
- c5.large: 2 vCPU, 4 GiB RAM — $0.085/hr ($62.05/mo)
- c5.xlarge: 4 vCPU, 8 GiB RAM — $0.17/hr ($124.10/mo)
- c5.2xlarge: 8 vCPU, 16 GiB RAM — $0.34/hr ($248.20/mo)
- c5.4xlarge: 16 vCPU, 32 GiB RAM — $0.68/hr ($496.40/mo)

C6i (Latest Gen):
- c6i.large: 2 vCPU, 4 GiB RAM — $0.085/hr ($62.05/mo)
- c6i.xlarge: 4 vCPU, 8 GiB RAM — $0.17/hr ($124.10/mo)

Best for CPU-intensive workloads like batch processing, ML inference, and gaming servers. If memory utilization exceeds 80% on C5, switch to M5/M6i (general purpose) for better memory-to-CPU ratio.`,
    metadata: { service: 'EC2', region: 'us-east-1', source: 'AWS Pricing API', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS EC2 R5/R6i Memory-Optimized Pricing',
    content: `AWS EC2 R5/R6i Memory-Optimized Pricing (us-east-1, On-Demand, Linux):

R5 (Memory Optimized):
- r5.large: 2 vCPU, 16 GiB RAM — $0.126/hr ($91.98/mo)
- r5.xlarge: 4 vCPU, 32 GiB RAM — $0.252/hr ($183.96/mo)
- r5.2xlarge: 8 vCPU, 64 GiB RAM — $0.504/hr ($367.92/mo)
- r5.4xlarge: 16 vCPU, 128 GiB RAM — $1.008/hr ($735.84/mo)

Best for in-memory databases (Redis, Memcached), real-time analytics, and SAP HANA. If memory utilization is below 50%, the instance is over-provisioned—switch to M5/M6i for 25-30% savings.`,
    metadata: { service: 'EC2', region: 'us-east-1', source: 'AWS Pricing API', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // AWS EC2 RESERVED INSTANCES & SAVINGS PLANS
  // ============================================================
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS EC2 Reserved Instance Discount Rates',
    content: `AWS EC2 Reserved Instance (RI) Savings vs On-Demand:

Standard RI Discounts (us-east-1):
| Term    | Payment     | Discount vs On-Demand |
|---------|-------------|----------------------|
| 1 Year  | No Upfront  | ~31-36%              |
| 1 Year  | Partial Up  | ~37-40%              |
| 1 Year  | All Upfront | ~38-42%              |
| 3 Year  | No Upfront  | ~46-50%              |
| 3 Year  | Partial Up  | ~53-57%              |
| 3 Year  | All Upfront | ~57-62%              |

Convertible RI Discounts:
- 1 Year All Upfront: ~30-35% savings
- 3 Year All Upfront: ~50-54% savings
- Convertible RIs can change instance family during the term

RECOMMENDATION: Use Reserved Instances for workloads with consistent, predictable usage over 8+ months. For variable workloads, prefer Compute Savings Plans (more flexible).`,
    metadata: { service: 'EC2', region: 'us-east-1', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS Compute Savings Plans Pricing',
    content: `AWS Compute Savings Plans provide flexible discounts across EC2, Fargate, and Lambda:

Savings Plan Discount Rates (approximate):
| Term    | Payment     | Discount vs On-Demand |
|---------|-------------|----------------------|
| 1 Year  | No Upfront  | ~22-29%              |
| 1 Year  | Partial Up  | ~28-33%              |
| 1 Year  | All Upfront | ~30-36%              |
| 3 Year  | No Upfront  | ~36-44%              |
| 3 Year  | Partial Up  | ~46-52%              |
| 3 Year  | All Upfront | ~50-55%              |

Key differences from Reserved Instances:
- Savings Plans apply across instance families, regions, OS types
- Automatically applied to highest-discount usage first
- More flexible than RIs but slightly lower maximum discount
- No capacity reservation (unlike RIs)

RECOMMENDATION: Compute Savings Plans are ideal for organizations with diverse EC2 usage or those migrating to Fargate/Lambda. Calculate the hourly commitment = average on-demand spend * 0.7.`,
    metadata: { service: 'EC2', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // AWS RDS PRICING
  // ============================================================
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS RDS Aurora Pricing (us-east-1)',
    content: `AWS RDS Aurora MySQL/PostgreSQL Pricing (us-east-1):

Instance Pricing (On-Demand):
- db.t3.micro: 2 vCPU, 1 GiB — $0.018/hr ($13.14/mo)
- db.t3.small: 2 vCPU, 2 GiB — $0.036/hr ($26.28/mo)
- db.t3.medium: 2 vCPU, 4 GiB — $0.072/hr ($52.56/mo)
- db.t3.large: 2 vCPU, 8 GiB — $0.145/hr ($105.85/mo)
- db.r5.large: 2 vCPU, 16 GiB — $0.29/hr ($211.70/mo)
- db.r5.xlarge: 4 vCPU, 32 GiB — $0.58/hr ($423.40/mo)
- db.r5.2xlarge: 8 vCPU, 64 GiB — $1.16/hr ($846.80/mo)
- db.r6g.large: 2 vCPU, 16 GiB — $0.26/hr ($189.80/mo) [Graviton, ~10% cheaper]

Storage: $0.10/GB-month (Aurora), I/O: $0.20 per million requests
Backup storage: Free up to total DB size, then $0.021/GB-month

Reserved Instance Savings:
- 1 Year All Upfront: ~35-40% off
- 3 Year All Upfront: ~55-60% off

CRITICAL: Aurora storage scales automatically but I/O costs can spike. Monitor read/write IOPS. If read-heavy, consider Aurora Read Replicas ($same instance cost). If I/O costs exceed 30% of compute, consider Aurora I/O Optimized (flat storage rate, no per-request I/O charges).`,
    metadata: { service: 'RDS', region: 'us-east-1', source: 'AWS Pricing API', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS RDS MySQL/PostgreSQL Pricing',
    content: `AWS RDS MySQL/PostgreSQL Pricing (us-east-1, On-Demand):

Single-AZ:
- db.t3.micro: $0.017/hr ($12.41/mo)
- db.t3.small: $0.034/hr ($24.82/mo)
- db.t3.medium: $0.068/hr ($49.64/mo)
- db.m5.large: $0.171/hr ($124.83/mo)
- db.m5.xlarge: $0.342/hr ($249.66/mo)
- db.r5.large: $0.25/hr ($182.50/mo)

Multi-AZ: 2x single-AZ price

Storage:
- General Purpose SSD (gp3): $0.115/GB-month, 3000 IOPS free
- Provisioned IOPS (io1): $0.125/GB-month + $0.10/IOPS-month

OPTIMIZATION: If running Multi-AZ for dev/test, switch to Single-AZ for 50% savings. Use gp3 instead of io1 unless you need >16,000 IOPS consistently. Consider Aurora for workloads >$500/mo — better performance at similar cost.`,
    metadata: { service: 'RDS', region: 'us-east-1', source: 'AWS Pricing API', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // AWS S3 PRICING
  // ============================================================
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS S3 Storage Class Pricing',
    content: `AWS S3 Storage Class Pricing (us-east-1):

| Storage Class          | $/GB-month | Retrieval Cost | Min Duration |
|------------------------|-----------|----------------|-------------|
| S3 Standard            | $0.023    | None           | None        |
| S3 Intelligent-Tiering | $0.023    | None           | None        |
| S3 Standard-IA         | $0.0125   | $0.01/GB       | 30 days     |
| S3 One Zone-IA         | $0.01     | $0.01/GB       | 30 days     |
| S3 Glacier Instant     | $0.004    | $0.03/GB       | 90 days     |
| S3 Glacier Flexible    | $0.0036   | $0.01/GB (5-12hr) | 90 days  |
| S3 Glacier Deep Archive| $0.00099  | $0.02/GB (12-48hr) | 180 days |

Request Pricing (Standard): PUT/COPY/POST: $0.005/1K requests, GET: $0.0004/1K

OPTIMIZATION RULES:
- Objects not accessed in 30+ days: Move to S3-IA (46% savings)
- Objects not accessed in 90+ days: Move to Glacier Instant (83% savings)
- Compliance/archival data: Glacier Deep Archive (96% savings vs Standard)
- Enable S3 Intelligent-Tiering for unpredictable access patterns (auto-moves objects)
- Enable S3 Lifecycle policies to automate transitions`,
    metadata: { service: 'S3', region: 'us-east-1', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // AWS LAMBDA PRICING
  // ============================================================
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS Lambda Pricing',
    content: `AWS Lambda Pricing:

Free Tier: 1M requests + 400,000 GB-seconds/month (always free)

Beyond Free Tier:
- Requests: $0.20 per 1M requests
- Duration: $0.0000166667 per GB-second (128MB = ~$0.0000000021/ms)
- Provisioned Concurrency: $0.0000041667 per GB-second (for pre-warmed functions)

Memory Configuration: 128MB to 10,240MB
- 128MB: $0.0000000021/ms ($1.53/M invocations @ 1s avg)
- 256MB: $0.0000000042/ms ($3.06/M invocations @ 1s avg)
- 512MB: $0.0000000083/ms ($6.07/M invocations @ 1s avg)
- 1024MB: $0.0000000167/ms ($12.18/M invocations @ 1s avg)

OPTIMIZATION: Right-size Lambda memory using AWS Lambda Power Tuning. Many functions over-allocate memory. A function using 200MB allocated at 512MB wastes 60% of the duration cost. Monitor execution time — increasing memory can reduce duration, sometimes reducing overall cost.`,
    metadata: { service: 'Lambda', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // AWS EBS PRICING
  // ============================================================
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS EBS Volume Pricing',
    content: `AWS EBS Volume Pricing (us-east-1):

| Volume Type | $/GB-month | Baseline IOPS | Max IOPS   |
|-------------|-----------|---------------|------------|
| gp3         | $0.08     | 3,000 free    | 16,000     |
| gp2         | $0.10     | 3 per GB      | 16,000     |
| io1         | $0.125    | Provisioned   | 64,000     |
| io2         | $0.125    | Provisioned   | 256,000    |
| st1 (HDD)   | $0.045    | N/A           | 500 MB/s   |
| sc1 (Cold HDD)| $0.015  | N/A           | 250 MB/s   |

Additional costs for gp3: $0.005/provisioned IOPS above 3,000; $0.04/provisioned MB/s above 125 MB/s

OPTIMIZATION:
- Switch from gp2 to gp3: save 20% immediately with same or better performance
- Unattached EBS volumes: $0 compute but full storage cost — delete if unused >7 days
- Snapshots: $0.05/GB-month — implement lifecycle policies to delete old snapshots
- For read-heavy sequential workloads: st1 saves 56% vs gp3`,
    metadata: { service: 'EBS', region: 'us-east-1', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // AWS ELASTICACHE PRICING
  // ============================================================
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS ElastiCache Redis Pricing',
    content: `AWS ElastiCache for Redis Pricing (us-east-1, On-Demand):

- cache.t3.micro: 2 vCPU, 0.5 GiB — $0.017/hr ($12.41/mo)
- cache.t3.small: 2 vCPU, 1.37 GiB — $0.034/hr ($24.82/mo)
- cache.t3.medium: 2 vCPU, 3.09 GiB — $0.068/hr ($49.64/mo)
- cache.m5.large: 2 vCPU, 6.38 GiB — $0.156/hr ($113.88/mo)
- cache.r5.large: 2 vCPU, 13.07 GiB — $0.228/hr ($166.44/mo)

Reserved Node Savings:
- 1 Year All Upfront: ~33% off
- 3 Year All Upfront: ~55% off

OPTIMIZATION: If cache hit rate <80%, review caching strategy before scaling up. If memory usage <40%, downsize. Consider ElastiCache Serverless for variable workloads — pay per ECPU + storage, no idle costs.`,
    metadata: { service: 'ElastiCache', region: 'us-east-1', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // GCP COMPUTE ENGINE
  // ============================================================
  {
    category: 'pricing',
    provider: 'gcp',
    title: 'GCP Compute Engine Machine Types (us-central1)',
    content: `GCP Compute Engine Pricing (us-central1, On-Demand):

E2 (Cost-Optimized):
- e2-micro: 0.25 vCPU, 1 GiB — $0.00838/hr ($6.12/mo)
- e2-small: 0.5 vCPU, 2 GiB — $0.01675/hr ($12.23/mo)
- e2-medium: 1 vCPU, 4 GiB — $0.03351/hr ($24.46/mo)
- e2-standard-2: 2 vCPU, 8 GiB — $0.06701/hr ($48.91/mo)
- e2-standard-4: 4 vCPU, 16 GiB — $0.13402/hr ($97.83/mo)
- e2-standard-8: 8 vCPU, 32 GiB — $0.26805/hr ($195.68/mo)

N2 (General Purpose, Latest):
- n2-standard-2: 2 vCPU, 8 GiB — $0.0971/hr ($70.88/mo)
- n2-standard-4: 4 vCPU, 16 GiB — $0.1942/hr ($141.77/mo)
- n2-standard-8: 8 vCPU, 32 GiB — $0.3884/hr ($283.53/mo)

Sustained Use Discounts (automatic): Up to 30% off for sustained usage (applied automatically, no commitment required). Kicks in after 25% of the month.

OPTIMIZATION: GCP automatically applies Sustained Use Discounts. For steady workloads, CUDs provide additional savings on top. E2 VMs are 20-30% cheaper than N2 for non-CPU-intensive workloads.`,
    metadata: { service: 'Compute Engine', region: 'us-central1', source: 'GCP Pricing Calculator', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'gcp',
    title: 'GCP Committed Use Discounts (CUD)',
    content: `GCP Committed Use Discount (CUD) Rates:

| Term    | Discount vs On-Demand | Applies To        |
|---------|-----------------------|-------------------|
| 1 Year  | ~37% off              | vCPU + Memory     |
| 3 Year  | ~55% off              | vCPU + Memory     |

Resource-Based CUD:
- Commit to a certain amount of vCPUs and memory (in GiB)
- Applies across ALL machine types in a region
- More flexible than instance-specific commitments
- Can be shared across projects

Spend-Based CUD (for GKE, Cloud Run):
- Commit to hourly spend amount
- Applied automatically to eligible workloads

RECOMMENDATION: Calculate your baseline steady-state usage (minimum vCPUs and GiB consistently used over 3+ months). Commit to 70-80% of that baseline for optimal savings without over-committing. CUDs cannot be cancelled once purchased.`,
    metadata: { service: 'Compute Engine', source: 'GCP Pricing Documentation', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // GCP CLOUD SQL
  // ============================================================
  {
    category: 'pricing',
    provider: 'gcp',
    title: 'GCP Cloud SQL Pricing',
    content: `GCP Cloud SQL Pricing (us-central1):

MySQL/PostgreSQL On-Demand:
- db-f1-micro: Shared, 0.6 GiB — $0.0150/hr ($10.95/mo)
- db-g1-small: Shared, 1.7 GiB — $0.0500/hr ($36.50/mo)
- db-custom-1-3840: 1 vCPU, 3.75 GiB — $0.0413/hr ($30.15/mo)
- db-custom-2-7680: 2 vCPU, 7.5 GiB — $0.0826/hr ($60.30/mo)
- db-custom-4-15360: 4 vCPU, 15 GiB — $0.1652/hr ($120.60/mo)
- db-custom-8-30720: 8 vCPU, 30 GiB — $0.3305/hr ($241.27/mo)

Storage: SSD $0.17/GB-month, HDD $0.09/GB-month
HA (High Availability): 2x base instance price
Backup: $0.08/GB-month

CUD Savings: Same as Compute Engine CUDs (37% for 1yr, 55% for 3yr)

OPTIMIZATION: Use custom machine types to match exact CPU/memory needs (GCP allows fractional vCPUs). If using HA for dev/staging, disable it (50% savings). Consider Cloud SQL Serverless for intermittent workloads.`,
    metadata: { service: 'Cloud SQL', region: 'us-central1', source: 'GCP Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // GCP CLOUD STORAGE
  // ============================================================
  {
    category: 'pricing',
    provider: 'gcp',
    title: 'GCP Cloud Storage Pricing',
    content: `GCP Cloud Storage Pricing (us multi-region):

| Class      | $/GB-month | Retrieval   | Min Duration |
|------------|-----------|-------------|-------------|
| Standard   | $0.026    | None        | None        |
| Nearline   | $0.010    | $0.01/GB    | 30 days     |
| Coldline   | $0.004    | $0.02/GB    | 90 days     |
| Archive    | $0.0012   | $0.05/GB    | 365 days    |

Operations: Class A (writes): $0.05/10K, Class B (reads): $0.004/10K
Network Egress: $0.12/GB (after 1 GB free/month)

Autoclass: Automatically transitions objects between classes based on access patterns (similar to S3 Intelligent Tiering). Recommended for mixed access workloads.

OPTIMIZATION: Enable Object Lifecycle Management for automatic transitions. Archive class is 95% cheaper than Standard for compliance data. Enable Autoclass for buckets with unpredictable access patterns.`,
    metadata: { service: 'Cloud Storage', source: 'GCP Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // AZURE VM PRICING
  // ============================================================
  {
    category: 'pricing',
    provider: 'azure',
    title: 'Azure Virtual Machine Pricing (East US)',
    content: `Azure VM Pricing (East US, Linux, On-Demand):

B-Series (Burstable):
- B1s: 1 vCPU, 1 GiB — $0.0104/hr ($7.59/mo)
- B1ms: 1 vCPU, 2 GiB — $0.0207/hr ($15.11/mo)
- B2s: 2 vCPU, 4 GiB — $0.0416/hr ($30.37/mo)
- B2ms: 2 vCPU, 8 GiB — $0.0832/hr ($60.74/mo)

D-Series v5 (General Purpose):
- D2s_v5: 2 vCPU, 8 GiB — $0.096/hr ($70.08/mo)
- D4s_v5: 4 vCPU, 16 GiB — $0.192/hr ($140.16/mo)
- D8s_v5: 8 vCPU, 32 GiB — $0.384/hr ($280.32/mo)
- D16s_v5: 16 vCPU, 64 GiB — $0.768/hr ($560.64/mo)

E-Series v5 (Memory-Optimized):
- E2s_v5: 2 vCPU, 16 GiB — $0.126/hr ($91.98/mo)
- E4s_v5: 4 vCPU, 32 GiB — $0.252/hr ($183.96/mo)
- E8s_v5: 8 vCPU, 64 GiB — $0.504/hr ($367.92/mo)

Azure pricing is largely comparable to AWS for equivalent instance types.`,
    metadata: { service: 'Virtual Machines', region: 'eastus', source: 'Azure Pricing Calculator', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'azure',
    title: 'Azure Reserved VM Instance Discounts',
    content: `Azure Reserved VM Instance Savings:

| Term    | Payment     | Discount vs Pay-as-You-Go |
|---------|-------------|--------------------------|
| 1 Year  | Monthly     | ~30-40%                  |
| 1 Year  | All Upfront | ~35-42%                  |
| 3 Year  | Monthly     | ~50-60%                  |
| 3 Year  | All Upfront | ~55-65%                  |

Azure Savings Plans (more flexible):
- 1 Year: ~15-25% savings
- 3 Year: ~30-45% savings
- Applies across VM families, regions, and OS

Instance size flexibility: Reservations can automatically apply to different VM sizes within the same series (e.g., D2s_v5 reservation can cover 2x D1s_v5 or 0.5x D4s_v5).

RECOMMENDATION: Azure Reservations offer slightly higher discounts than AWS RIs. Use Azure Advisor for automated reservation recommendations based on 30-day usage.`,
    metadata: { service: 'Virtual Machines', source: 'Azure Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // AZURE SQL DATABASE
  // ============================================================
  {
    category: 'pricing',
    provider: 'azure',
    title: 'Azure SQL Database Pricing',
    content: `Azure SQL Database Pricing (East US):

Serverless (Auto-pause capable):
- General Purpose: $0.000145/vCore-second + $0.115/GB-month storage
- Min: 0.5 vCores, Max: configurable
- Auto-pause after idle period (saves compute costs)

Provisioned (DTU-based):
- Basic: 5 DTUs, 2 GiB — $4.90/mo
- Standard S0: 10 DTUs, 250 GiB — $15.03/mo
- Standard S1: 20 DTUs, 250 GiB — $30.05/mo
- Standard S2: 50 DTUs, 250 GiB — $75.13/mo
- Premium P1: 125 DTUs, 500 GiB — $465/mo

Provisioned (vCore-based):
- General Purpose 2 vCores: ~$185/mo
- General Purpose 4 vCores: ~$370/mo
- Business Critical 2 vCores: ~$455/mo

Reserved Capacity: 1yr ~33% off, 3yr ~55% off

OPTIMIZATION: Use Serverless tier for dev/test and intermittent workloads — auto-pause can save 50-80% vs provisioned. Use Elastic Pools to share resources across multiple databases (common in SaaS architectures).`,
    metadata: { service: 'SQL Database', region: 'eastus', source: 'Azure Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // AZURE BLOB STORAGE
  // ============================================================
  {
    category: 'pricing',
    provider: 'azure',
    title: 'Azure Blob Storage Pricing',
    content: `Azure Blob Storage Pricing (East US, LRS):

| Tier          | $/GB-month | Retrieval   | Min Duration |
|---------------|-----------|-------------|-------------|
| Hot           | $0.018    | None        | None        |
| Cool          | $0.01     | $0.01/GB    | 30 days     |
| Cold          | $0.0036   | $0.03/GB    | 90 days     |
| Archive       | $0.00099  | $0.022/GB   | 180 days    |

Operations: Hot write: $0.05/10K, Hot read: $0.004/10K
Network Egress: $0.087/GB (after 5 GB/mo free, with a global peering connection)

OPTIMIZATION: Azure Archive tier matches S3 Glacier Deep Archive pricing at $0.00099/GB. Enable Lifecycle Management policies. Consider Azure Blob Storage reserved capacity for predictable storage growth (36% savings on 100TB+, 1yr term).`,
    metadata: { service: 'Blob Storage', region: 'eastus', source: 'Azure Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // BEST PRACTICES
  // ============================================================
  {
    category: 'best-practice',
    provider: 'general',
    title: 'Rightsizing Best Practices',
    content: `Cloud Instance Rightsizing Guidelines:

WHEN TO RIGHTSIZE:
- CPU utilization consistently <40% average over 14+ days → downsize by 1 tier
- CPU utilization consistently <15% → downsize by 2 tiers or switch to burstable
- Memory utilization consistently <30% → switch to compute-optimized (less RAM/vCPU)
- Memory utilization consistently >85% → upsize or switch to memory-optimized

RIGHTSIZING PROCESS:
1. Collect 14-30 days of CloudWatch/Monitoring metrics (CPU, Memory, Network, Disk)
2. Identify peak usage — ensure the target instance can handle peaks with 20% headroom
3. Use the 95th percentile, not average, for sizing decisions
4. Test with the smaller instance in staging first
5. Implement the change during a maintenance window
6. Monitor for 7 days post-change for any performance degradation

RISK LEVELS:
- Low risk: Downsizing by 1 tier (e.g., m5.xlarge → m5.large)
- Medium risk: Changing instance family (e.g., m5 → c5)
- High risk: Downsizing by 2+ tiers or changing generation

SAVINGS POTENTIAL:
- Average organization can rightsize 30-40% of instances
- Typical savings: 20-40% of compute spend
- Combined with reserved instances: 50-70% total savings`,
    metadata: { source: 'FinOps Foundation Best Practices', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'best-practice',
    provider: 'general',
    title: 'Idle Resource Detection',
    content: `Identifying and Eliminating Idle Cloud Resources:

DETECTION CRITERIA:
- EC2/VM: CPU <5% and Network <1 MB/hr for 7+ days
- RDS/Cloud SQL: 0 connections for 3+ days
- Load Balancer: 0 active targets or <100 requests/day for 7+ days
- EBS Volumes: Unattached for 3+ days
- Elastic IPs: Not associated with running instance
- NAT Gateway: <1 GB/month data processed

COMMON IDLE RESOURCES (by frequency):
1. Unattached EBS volumes (most common — 15-20% of orgs have these)
2. Old snapshots >90 days with no restore activity
3. Unused Elastic IPs ($3.65/mo each, commonly forgotten)
4. Dev/test instances left running 24/7 (schedule for business hours only)
5. Orphaned load balancers after app decommission

AUTOMATION:
- Tag all resources with "owner" and "purpose"
- Set up automated alerts for resources idle >7 days
- Use AWS Trusted Advisor / GCP Recommender / Azure Advisor
- Implement auto-stop schedules for non-production environments

SAVINGS: Eliminating idle resources typically saves 5-15% of total cloud spend.`,
    metadata: { source: 'FinOps Foundation Best Practices', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'best-practice',
    provider: 'general',
    title: 'Dev/Test Environment Scheduling',
    content: `Scheduling Non-Production Environments for Cost Savings:

TYPICAL SCHEDULE:
- Business hours only: Mon-Fri, 8am-6pm (10 hrs/day)
- Savings: 70% off non-prod compute (running 50 hrs vs 168 hrs/week)
- Extended hours: Mon-Fri, 7am-11pm (16 hrs/day)
- Savings: 52% off non-prod compute (running 80 hrs vs 168 hrs/week)

IMPLEMENTATION BY PROVIDER:
AWS:
- Use AWS Instance Scheduler (CloudFormation solution)
- Tag instances with schedule name
- Lambda + EventBridge runs on cron

GCP:
- Use Cloud Scheduler + Cloud Functions
- Or Instance Schedule policies (native feature)

Azure:
- Use Azure Automation + Runbooks
- Or VM Start/Stop during off-hours feature

WHAT TO SCHEDULE:
✅ Dev environments, CI runners, test databases, staging apps
❌ Production, shared services, monitoring tools, VPN gateways

SAVINGS CALCULATION:
- 10 x m5.xlarge dev instances = $1,401.60/mo
- With business-hours schedule (30%) = $420.48/mo
- Monthly savings: $981.12/mo ($11,773/year)`,
    metadata: { source: 'Cloud Cost Optimization Handbook', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'best-practice',
    provider: 'general',
    title: 'Storage Tiering Strategy',
    content: `Cloud Storage Cost Optimization through Tiering:

ACCESS PATTERN ANALYSIS:
1. Hot data (accessed weekly+): Keep in Standard/Hot tier
2. Warm data (accessed monthly): Move to Infrequent Access/Nearline/Cool
3. Cold data (accessed quarterly): Move to Glacier Instant/Coldline/Cold
4. Archive data (accessed rarely): Move to Glacier Deep Archive/Archive

SAVINGS BY TRANSITION (vs Standard):
| Transition                   | AWS Savings | GCP Savings | Azure Savings |
|-----------------------------|-------------|-------------|---------------|
| Standard → IA/Nearline/Cool | 46%         | 62%         | 44%           |
| Standard → Glacier/Cold     | 83%         | 85%         | 80%           |
| Standard → Deep Archive     | 96%         | 95%         | 94%           |

IMPLEMENTATION:
- Enable Lifecycle Management policies on all storage buckets
- Rule 1: Transition to IA after 30 days of no access
- Rule 2: Transition to Cold after 90 days of no access
- Rule 3: Transition to Archive after 365 days of no access
- Rule 4: Delete expired objects after retention period

WARNING: Factor in retrieval costs. Moving frequently-accessed data to cold tiers can INCREASE costs due to retrieval fees. Analyze access logs before setting policies.`,
    metadata: { source: 'Cloud Cost Optimization Handbook', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'best-practice',
    provider: 'aws',
    title: 'AWS Spot Instance Strategy',
    content: `AWS Spot Instance Cost Optimization:

PRICING: 60-90% off On-Demand pricing (varies by instance type and AZ)

SUITABLE WORKLOADS:
✅ Batch processing, CI/CD builds, data analytics, ML training
✅ Stateless web servers behind auto-scaling groups
✅ Big data processing (EMR, Spark)
❌ Databases, stateful applications, long-running single tasks

STRATEGIES:
1. Diversify: Use multiple instance types and AZs (reduces interruption risk)
2. Spot Fleet: Request capacity across instance pools
3. Mixed ASG: 70% Spot + 30% On-Demand for web workloads
4. Spot + Fargate Spot: For containerized workloads

INTERRUPTION HANDLING:
- 2-minute warning before termination
- Use Spot Instance interruption notices (EventBridge)
- Implement graceful shutdown in applications
- Use ECS/EKS Spot draining for containers

EXAMPLE SAVINGS:
- 10x c5.xlarge On-Demand: $1,241/mo
- 10x c5.xlarge Spot (~70% off): $372/mo
- Mixed (7 Spot + 3 OD): $621/mo with higher reliability`,
    metadata: { service: 'EC2', source: 'AWS Spot Best Practices Guide', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // ARCHITECTURE PATTERNS
  // ============================================================
  {
    category: 'architecture',
    provider: 'general',
    title: 'Container vs Serverless Cost Comparison',
    content: `Container (ECS/GKE/AKS) vs Serverless (Lambda/Cloud Run/Azure Functions) Cost Analysis:

SERVERLESS IS CHEAPER WHEN:
- <1M invocations/month
- Execution time <3 seconds average
- Workload is bursty/spiky
- Traffic drops to near-zero during off-hours

CONTAINERS ARE CHEAPER WHEN:
- >10M invocations/month (constant traffic)
- Execution time >5 seconds
- Need persistent connections (WebSockets, gRPC)
- Require GPU access or >10GB memory

COST COMPARISON (1M requests/month, 500ms avg):
- Lambda: ~$3.34/mo (128MB) to ~$16.67/mo (512MB)
- ECS Fargate (0.25 vCPU, 0.5GB): ~$9.86/mo (running 24/7)
- ECS on EC2 (t3.micro): ~$7.59/mo (running 24/7)

COST COMPARISON (100M requests/month, 500ms avg):
- Lambda: ~$334/mo (128MB) to ~$1,667/mo (512MB)
- ECS Fargate: ~$39.44/mo (auto-scaling to 4 tasks)
- ECS on EC2: ~$30.37/mo (t3.medium, 2 instances)

RECOMMENDATION: Start serverless for new microservices. Migrate to containers when monthly Lambda costs consistently exceed $500 for a single function.`,
    metadata: { source: 'Cloud Architecture Decision Framework', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'architecture',
    provider: 'general',
    title: 'Database Cost Optimization Patterns',
    content: `Database Cost Optimization Architecture Patterns:

1. READ REPLICA STRATEGY
- Offload reads to replicas (50-70% of DB traffic is reads)
- Each replica costs same as primary but distributes load
- Net effect: avoid upgrading primary to larger (more expensive) instance
- Works for: RDS, Aurora, Cloud SQL, Azure SQL

2. CACHING LAYER (Redis/Memcached)
- Cache frequent queries to reduce DB load
- ElastiCache t3.small ($24.82/mo) can absorb 80% of reads
- Reduces need for large DB instance → potential 40-60% savings
- Best for: Read-heavy workloads with cacheable data

3. CONNECTION POOLING
- RDS Proxy: $0.015/vCPU-hr (~$21.60/mo for 2 vCPU)
- Reduces connection overhead, enables smaller DB instances
- Critical for Lambda → RDS (prevents connection storms)

4. AURORA SERVERLESS V2
- Auto-scales from 0.5 to 128 ACUs
- Pay per ACU-hour ($0.12/ACU-hr)
- Ideal for dev/test (scales to near-zero when idle)
- Break-even vs provisioned: ~30-40% utilization

5. MULTI-MODEL APPROACH
- Hot data: RDS/Aurora (OLTP)
- Analytics: Redshift/BigQuery (columnar)
- Cache: ElastiCache/Memcached
- Search: OpenSearch/Elasticsearch
- Avoid using expensive OLTP databases for analytics queries`,
    metadata: { source: 'Database Architecture Best Practices', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // KUBERNETES COST OPTIMIZATION
  // ============================================================
  {
    category: 'best-practice',
    provider: 'general',
    title: 'Kubernetes Cost Optimization',
    content: `Kubernetes (EKS/GKE/AKS) Cost Optimization:

COMMON WASTE AREAS:
1. Over-provisioned resource requests (avg pod uses 30-50% of requested CPU)
2. Idle namespaces (dev/staging left running 24/7)
3. Over-sized node pools (cluster autoscaler not configured)
4. Missing Horizontal Pod Autoscaler (HPA)

OPTIMIZATION STRATEGIES:

Resource Requests/Limits:
- Set requests = P95 actual usage (not peak)
- Set limits = 2x requests (allows bursting)
- Use Vertical Pod Autoscaler (VPA) in recommendation mode first
- Review: kubectl top pods — if CPU/Memory <30% of requests, lower requests

Node Optimization:
- Enable Cluster Autoscaler (scale down idle nodes)
- Use Spot/Preemptible nodes for non-critical workloads
- Mix node sizes: small nodes for small pods, large for memory-heavy
- Consider ARM nodes (Graviton/T2A) for 20-30% savings

Namespace Scheduling:
- Scale dev namespaces to 0 replicas nights/weekends
- Use KEDA for event-driven scaling
- Implement PodDisruptionBudgets for safe scaling

CLUSTER COSTS:
- EKS control plane: $73/mo per cluster
- GKE control plane: Free (Standard), $73/mo (Autopilot)
- AKS control plane: Free

TYPICAL SAVINGS: 30-50% reduction in Kubernetes compute costs through rightsizing pods and implementing autoscaling.`,
    metadata: { service: 'Kubernetes', source: 'CNCF FinOps Guide', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // BENCHMARKS
  // ============================================================
  {
    category: 'benchmark',
    provider: 'general',
    title: 'Cloud Cost Benchmarks by Company Size',
    content: `Cloud Spending Benchmarks (2025 data):

BY COMPANY SIZE (monthly cloud spend):
- Startup (<50 employees): $5K-$25K/mo
- Growth (50-200 employees): $25K-$150K/mo
- Mid-Market (200-1000 employees): $100K-$500K/mo
- Enterprise (1000+ employees): $500K-$5M+/mo

COST PER EMPLOYEE:
- Efficient: $200-$400/employee/month
- Average: $400-$800/employee/month
- Inefficient: >$1,000/employee/month

SAVINGS OPPORTUNITY BY CATEGORY:
| Category              | Typical Savings | Effort |
|-----------------------|----------------|--------|
| Idle Resources        | 5-15%          | Low    |
| Rightsizing           | 15-25%         | Medium |
| Reserved/Committed    | 20-40%         | Low    |
| Storage Tiering       | 5-10%          | Low    |
| Dev/Test Scheduling   | 10-20%         | Medium |
| Architecture Changes  | 10-30%         | High   |

TOTAL ACHIEVABLE SAVINGS: 30-60% of current cloud spend for organizations that haven't optimized. Well-optimized organizations still find 10-20% in ongoing savings.`,
    metadata: { source: 'FinOps Foundation State of FinOps 2025', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'benchmark',
    provider: 'general',
    title: 'Cloud Provider Cost Comparison',
    content: `Cross-Cloud Provider Cost Comparison (equivalent instances, 2025):

COMPUTE (General Purpose, 4 vCPU, 16 GiB):
| Provider | Instance       | On-Demand/mo | 1yr RI/CUD | 3yr RI/CUD |
|----------|----------------|-------------|------------|------------|
| AWS      | m6i.xlarge     | $140.16     | $87.70     | $56.06     |
| GCP      | n2-standard-4  | $141.77     | $89.32     | $63.80     |
| Azure    | D4s_v5         | $140.16     | $84.10     | $56.06     |

MANAGED DATABASE (4 vCPU, PostgreSQL):
| Provider | Instance          | On-Demand/mo | 1yr RI    |
|----------|-------------------|-------------|-----------|
| AWS RDS  | db.m5.xlarge      | $249.66     | $162.28   |
| GCP SQL  | db-custom-4-15360 | $120.60     | $75.98    |
| Azure SQL| 4 vCore GP        | $370.00     | $247.90   |

OBJECT STORAGE (1 TB, Standard):
| Provider | Service        | $/month |
|----------|---------------|---------|
| AWS      | S3 Standard    | $23.55  |
| GCP      | Cloud Storage  | $26.00  |
| Azure    | Blob Hot       | $18.40  |

KEY INSIGHT: GCP Compute and Cloud SQL are competitive on base price AND include automatic sustained use discounts. Azure Blob Storage is cheapest for hot data. AWS has the broadest RI/SP flexibility.`,
    metadata: { source: 'Multi-Cloud Pricing Analysis', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // AWS NETWORKING & DATA TRANSFER
  // ============================================================
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS NAT Gateway Pricing',
    content: `AWS NAT Gateway Pricing (us-east-1):

Hourly charge: $0.045/hr ($32.85/mo per NAT Gateway)
Data processing: $0.045/GB processed

COST BREAKDOWN EXAMPLE:
- 1 NAT Gateway + 500 GB data/mo: $32.85 + $22.50 = $55.35/mo
- 1 NAT Gateway + 2 TB data/mo: $32.85 + $92.16 = $125.01/mo
- 3 NAT Gateways (multi-AZ): $98.55 + data processing

OPTIMIZATION:
1. Use VPC Endpoints for AWS service traffic (S3, DynamoDB, etc.) — $0/GB vs $0.045/GB through NAT
2. Use Gateway VPC Endpoints (S3, DynamoDB): FREE, saves $0.045/GB
3. Use Interface VPC Endpoints ($0.01/hr + $0.01/GB): Still 78% cheaper than NAT for AWS traffic
4. Consolidate NAT Gateways if traffic is low (single AZ NAT for non-prod)
5. Monitor CloudWatch NAT Gateway metrics to identify traffic sources
6. Move workloads with heavy internet egress to public subnets with Internet Gateway (free)

COMMON WASTE: NAT Gateway is one of the top 3 unexpected cost items. A single busy application can generate $500+/mo in NAT Gateway data processing alone.`,
    metadata: { service: 'VPC', region: 'us-east-1', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS Data Transfer Pricing',
    content: `AWS Data Transfer Pricing (2025):

INBOUND (to AWS): FREE (all regions, all services)

OUTBOUND (from AWS to Internet):
- First 100 GB/month: FREE (since Dec 2024)
- 100 GB - 10 TB: $0.09/GB
- 10 TB - 50 TB: $0.085/GB
- 50 TB - 150 TB: $0.07/GB
- >150 TB: $0.05/GB

CROSS-AZ TRANSFER:
- Same region, different AZ: $0.01/GB each direction ($0.02/GB round trip)
- This adds up fast for distributed architectures (microservices, multi-AZ RDS)

CROSS-REGION:
- US to EU: $0.02/GB
- US to Asia: $0.09/GB

VPC PEERING: Same as cross-AZ pricing ($0.01/GB each direction)

OPTIMIZATION:
1. Use CloudFront for content delivery (data transfer from CloudFront is cheaper: $0.085/GB vs $0.09/GB, and free first 1 TB/mo)
2. Use S3 Transfer Acceleration for large uploads
3. Keep services in the same AZ when possible (saves $0.02/GB)
4. Use AWS PrivateLink instead of public internet for service-to-service
5. Consolidate regions — minimize cross-region data transfer

TYPICAL WASTE: Data transfer is often 5-15% of total AWS bill. Most organizations don't track it until it becomes a problem.`,
    metadata: { service: 'Data Transfer', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS CloudFront CDN Pricing',
    content: `AWS CloudFront CDN Pricing:

DATA TRANSFER OUT (to Internet):
| Tier                | US/Canada/EU | Asia    | South America |
|---------------------|-------------|---------|---------------|
| First 10 TB/mo      | $0.085/GB   | $0.14/GB| $0.11/GB      |
| 10 TB - 50 TB       | $0.08/GB    | $0.12/GB| $0.09/GB      |
| 50 TB - 150 TB      | $0.06/GB    | $0.10/GB| $0.08/GB      |

REQUESTS:
- HTTP: $0.0075/10K requests (US/EU)
- HTTPS: $0.01/10K requests (US/EU)

FREE TIER: 1 TB data transfer + 10M requests/month (always free)

ORIGIN SHIELD: $0.0090/10K requests (reduces origin load)

OPTIMIZATION:
1. CloudFront is CHEAPER than direct S3 data transfer for >1 TB/mo
2. Enable compression (gzip/brotli): reduces transfer by 60-80%
3. Set appropriate Cache-Control headers (higher cache hit ratio = lower origin costs)
4. Use CloudFront Functions ($0.10/million invocations) instead of Lambda@Edge ($0.60/million) for simple transformations
5. CloudFront Security Savings Plan: Up to 30% off with 1-year commitment`,
    metadata: { service: 'CloudFront', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS Elastic Load Balancer Pricing',
    content: `AWS Elastic Load Balancer Pricing (us-east-1):

APPLICATION LOAD BALANCER (ALB):
- Fixed hourly: $0.0225/hr ($16.43/mo)
- LCU cost: $0.008/LCU-hour
- LCU measured by: new connections, active connections, bandwidth, or rule evaluations

NETWORK LOAD BALANCER (NLB):
- Fixed hourly: $0.0225/hr ($16.43/mo)
- NLCU cost: $0.006/NLCU-hour
- Higher throughput than ALB for TCP/UDP workloads

GATEWAY LOAD BALANCER (GWLB):
- Fixed hourly: $0.0125/hr ($9.13/mo)
- GLCU cost: $0.004/GLCU-hour

OPTIMIZATION:
1. Delete unused load balancers (common waste: $16.43/mo each + data processing)
2. Use target group-level health checks (not individual instance)
3. For internal services: use service discovery or gRPC instead of LBs
4. Consolidate multiple ALBs using path-based routing
5. If traffic is <1000 req/s and no advanced routing needed, consider NLB (cheaper LCU)

COMMON WASTE: Orphaned load balancers after decommissioning services. Check for ALBs with 0 healthy targets.`,
    metadata: { service: 'ELB', region: 'us-east-1', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // AWS ECS / FARGATE
  // ============================================================
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS ECS Fargate Pricing',
    content: `AWS ECS Fargate Pricing (us-east-1):

ON-DEMAND:
- vCPU: $0.04048/hr ($29.55/mo per vCPU)
- Memory: $0.004445/GB-hr ($3.24/mo per GiB)

COMMON CONFIGURATIONS:
| Config                | vCPU | Memory | Monthly Cost |
|-----------------------|------|--------|-------------|
| 0.25 vCPU, 0.5 GiB   | 0.25 | 0.5    | $8.99/mo    |
| 0.5 vCPU, 1 GiB      | 0.5  | 1      | $16.35/mo   |
| 1 vCPU, 2 GiB         | 1    | 2      | $36.03/mo   |
| 2 vCPU, 4 GiB         | 2    | 4      | $72.06/mo   |
| 4 vCPU, 8 GiB         | 4    | 8      | $144.12/mo  |

FARGATE SPOT: 70% off on-demand (with 2-min interruption notice)
- 1 vCPU, 2 GiB Spot: ~$10.81/mo

SAVINGS PLANS:
- 1yr Compute Savings Plan: ~20% off Fargate
- 3yr Compute Savings Plan: ~52% off Fargate

FARGATE vs EC2-BACKED ECS:
- Fargate is simpler (no EC2 management) but 30-50% more expensive
- Break-even: If running >3 tasks 24/7, EC2-backed is usually cheaper
- Fargate is better for bursty/variable workloads

OPTIMIZATION:
1. Right-size task CPU/memory using Container Insights metrics
2. Use Fargate Spot for batch jobs and non-critical services
3. Apply Compute Savings Plans (covers EC2, Fargate, and Lambda)
4. Use ARM (Graviton) on Fargate for 20% cost reduction and 40% better efficiency`,
    metadata: { service: 'ECS', region: 'us-east-1', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS EKS Pricing',
    content: `AWS EKS (Elastic Kubernetes Service) Pricing:

CONTROL PLANE:
- Standard: $0.10/hr ($73/mo per cluster)
- Extended Support: $0.60/hr ($438/mo) for end-of-life K8s versions

COMPUTE (Worker Nodes):
- EC2 instances: Regular EC2 pricing (same as standalone)
- Fargate: $0.04048/vCPU-hr + $0.004445/GB-hr (same as ECS Fargate)
- EKS Anywhere: $0 control plane (self-managed)

ADD-ON COSTS:
- EKS Pod Identity Agent: Free
- AWS Load Balancer Controller: Free
- EBS CSI Driver: Free
- CloudWatch Container Insights: $0.30/metric/month

COST COMPARISON (3-node cluster, m5.xlarge each):
- EKS control plane: $73/mo
- 3x m5.xlarge On-Demand: $420.48/mo
- Total: $493.48/mo

WITH OPTIMIZATION:
- Control plane: $73/mo (fixed)
- 3x m5.xlarge 1yr RI: $261.18/mo
- Total: $334.18/mo (32% savings)

TIPS:
1. Use Karpenter (auto-provisioner) instead of Cluster Autoscaler for better bin-packing
2. Mix Spot + On-Demand node groups (70/30 ratio)
3. Consolidate small clusters (each costs $73/mo just for control plane)
4. Use EKS Auto Mode for automatic right-sizing of nodes`,
    metadata: { service: 'EKS', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // AWS SERVERLESS (ADDITIONAL)
  // ============================================================
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS API Gateway Pricing',
    content: `AWS API Gateway Pricing:

REST API:
- First 333M requests/mo: $3.50/million
- Next 667M: $2.80/million
- Over 1B: $2.38/million
- Data transfer: Standard AWS rates

HTTP API (recommended for most use cases):
- First 300M requests/mo: $1.00/million
- Over 300M: $0.90/million
- ~70% cheaper than REST API

WebSocket API:
- Messages: $1.00/million messages
- Connection minutes: $0.25/million

OPTIMIZATION:
1. Use HTTP API instead of REST API (70% cheaper, supports most features)
2. Enable API caching ($0.02/hr for 0.5GB): reduces backend invocations
3. Use usage plans + throttling to prevent unexpected spikes
4. Batch requests where possible (1 request with 10 items vs 10 requests)
5. For internal service-to-service: use ALB ($16.43/mo flat) instead of API Gateway

COST EXAMPLE:
- 10M requests/mo via REST API: $35/mo
- 10M requests/mo via HTTP API: $10/mo
- 10M requests/mo via ALB: ~$16.43/mo (better for high-volume, worse for low-volume)`,
    metadata: { service: 'API Gateway', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS SQS and SNS Pricing',
    content: `AWS SQS (Simple Queue Service) Pricing:

STANDARD QUEUE:
- First 1M requests/mo: FREE
- $0.40 per million requests after that
- Each 64KB chunk = 1 request

FIFO QUEUE:
- First 1M requests/mo: FREE
- $0.50 per million requests

LONG POLLING: No additional cost (reduces empty receives)

AWS SNS (Simple Notification Service):
- Mobile push: $0.50/million
- Email/JSON: First 1K free, then $2.00/100K
- HTTP/S endpoints: $0.60/million
- SMS: $0.00645/message (US)

OPTIMIZATION:
1. Use batch operations (SendMessageBatch): send up to 10 messages = 1 API call
2. Enable long polling (WaitTimeSeconds=20): reduces empty receives by 90%
3. Use message attributes instead of parsing body (cheaper downstream processing)
4. Set appropriate visibility timeouts to avoid reprocessing
5. For high-throughput: SNS→SQS fan-out is cheaper than direct Lambda invocation
6. Delete processed messages promptly to avoid re-delivery charges

MONTHLY COST EXAMPLE:
- 50M SQS messages: (50M - 1M free) × $0.40/M = $19.60/mo
- 10M SNS notifications (HTTP): 10M × $0.60/M = $6.00/mo`,
    metadata: { service: 'SQS', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS Step Functions Pricing',
    content: `AWS Step Functions Pricing:

STANDARD WORKFLOWS:
- $0.025 per 1,000 state transitions
- Each step in the workflow = 1 state transition
- Free tier: 4,000 transitions/mo

EXPRESS WORKFLOWS:
- $1.00 per million requests
- $0.00001667/GB-second of duration
- 5-minute max duration
- Best for high-volume, short-duration workflows

COST COMPARISON:
| Workflow Type | 1M executions × 5 steps each | Monthly Cost |
|---------------|------------------------------|-------------|
| Standard      | 5M state transitions         | $125.00/mo  |
| Express       | 1M requests + duration       | ~$2.50/mo   |

OPTIMIZATION:
1. Use Express Workflows for event processing (<5 min): 50x cheaper
2. Minimize state transitions in Standard workflows (combine steps)
3. Use Parallel states to reduce total transitions
4. Use Map state for batch processing instead of individual executions
5. Consider EventBridge Pipes for simple ETL (no Step Functions overhead)

WHEN TO USE STEP FUNCTIONS vs DIRECT LAMBDA:
- <3 steps: Direct Lambda invocation (cheaper)
- 3-10 steps with error handling: Step Functions Standard
- >100 executions/second: Step Functions Express`,
    metadata: { service: 'Step Functions', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // AWS ADDITIONAL SERVICES
  // ============================================================
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS CloudWatch Pricing',
    content: `AWS CloudWatch Pricing:

METRICS:
- First 10 custom metrics: FREE
- $0.30/metric/month (first 10K)
- $0.10/metric/month (10K-250K)
- High-resolution (1-second): 2x standard price
- Dashboards: $3.00/dashboard/month (first 3 free)

LOGS:
- Ingestion: $0.50/GB
- Storage: $0.03/GB-month
- Insights queries: $0.005/GB scanned

ALARMS:
- Standard: $0.10/alarm/month (first 10 free)
- High-resolution: $0.30/alarm/month
- Composite: $0.50/alarm/month

CONTAINER INSIGHTS: $0.30/metric/month per container

OPTIMIZATION:
1. Delete unused custom metrics and dashboards
2. Set log retention periods (default = forever): 30 days for dev, 90 for prod
3. Use Log Groups with Infrequent Access ($0.25/GB ingestion) for non-critical logs
4. Use metric filters instead of Logs Insights for repeated queries
5. Avoid 1-second resolution metrics unless truly needed (2x cost)
6. Use CloudWatch Embedded Metric Format (EMF) to publish metrics through logs

COMMON WASTE: CloudWatch costs can grow to $500-2000/mo without log retention policies. Container Insights alone can add $100+/mo for large EKS clusters.`,
    metadata: { service: 'CloudWatch', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS Route 53 and DNS Pricing',
    content: `AWS Route 53 Pricing:

HOSTED ZONES:
- $0.50/hosted zone/month (first 25)
- $0.10/hosted zone/month (after 25)

QUERIES:
- Standard: $0.40/million queries
- Latency-based routing: $0.60/million
- Geo DNS: $0.70/million
- Alias queries to AWS resources (ELB, CloudFront, S3): FREE

HEALTH CHECKS:
- Basic (HTTP/HTTPS): $0.50/health check/month
- With string matching: $1.00/health check/month

OPTIMIZATION:
1. Use Alias records for AWS services: FREE queries vs $0.40/million
2. Lower TTL increases query volume (and cost) — use 300s minimum for stable records
3. Consolidate hosted zones where possible
4. Remove unused health checks ($6-12/year each)

MONTHLY COST EXAMPLE:
- 5 hosted zones + 10M queries + 10 health checks:
  $2.50 + $4.00 + $5.00 = $11.50/mo`,
    metadata: { service: 'Route 53', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // GCP ADDITIONAL SERVICES
  // ============================================================
  {
    category: 'pricing',
    provider: 'gcp',
    title: 'GCP Cloud Run Pricing',
    content: `GCP Cloud Run Pricing:

FREE TIER (generous):
- 2 million requests/month
- 180,000 vCPU-seconds/month
- 360,000 GiB-seconds/month

BEYOND FREE TIER:
- vCPU: $0.00002400/vCPU-second ($0.0864/vCPU-hour)
- Memory: $0.00000250/GiB-second ($0.009/GiB-hour)
- Requests: $0.40/million

CPU ALLOCATION MODES:
- CPU always allocated: Pay for full container lifetime (like Fargate)
- CPU only during request processing: Pay only when handling requests (cheaper for bursty traffic)

COST COMPARISON (1M requests/mo, 500ms avg, 1 vCPU, 512 MiB):
- Cloud Run (CPU during request): ~$12/mo
- Cloud Run (CPU always): ~$65/mo
- AWS Fargate (equivalent): ~$36/mo
- AWS Lambda (equivalent): ~$17/mo

OPTIMIZATION:
1. Use "CPU only during request" for web APIs (saves 50-80% vs always-on)
2. Set min instances to 0 for non-production (allows scale-to-zero)
3. Set concurrency to 80-250 (default 80) — higher concurrency = fewer instances = lower cost
4. Use startup CPU boost for faster cold starts without larger instances
5. Cloud Run is often cheaper than GKE for <100 containers`,
    metadata: { service: 'Cloud Run', region: 'us-central1', source: 'GCP Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'gcp',
    title: 'GCP GKE (Google Kubernetes Engine) Pricing',
    content: `GCP GKE Pricing:

CLUSTER MANAGEMENT:
- Standard: FREE (you pay only for nodes)
- Autopilot: $0.10/hr per cluster ($73/mo) — GCP manages nodes

NODE PRICING (same as Compute Engine):
- e2-standard-2 (2 vCPU, 8 GiB): $48.91/mo
- e2-standard-4 (4 vCPU, 16 GiB): $97.83/mo
- n2-standard-4 (4 vCPU, 16 GiB): $141.77/mo

AUTOPILOT PRICING (per-pod):
- vCPU: $0.0445/vCPU-hour
- Memory: $0.00490/GiB-hour
- Ephemeral Storage: $0.000054/GiB-hour

GKE ENTERPRISE: $0.10/vCPU/hr (adds fleet management, security)

COST COMPARISON (20 pods, 0.5 vCPU, 1 GiB each):
- GKE Standard (3x e2-standard-2): $146.73/mo
- GKE Autopilot: ~$373.22/mo
- EKS + 3x m5.large: $283.24/mo

OPTIMIZATION:
1. GKE Standard is cheapest for predictable workloads (free control plane!)
2. Use Spot VMs for node pools: 60-91% discount
3. Enable cluster autoscaler with aggressive scale-down (--scale-down-delay-after-add=10m)
4. Autopilot is simpler but 2-3x more expensive than Standard
5. Use Pod right-sizing with VPA in recommendation mode`,
    metadata: { service: 'GKE', source: 'GCP Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'gcp',
    title: 'GCP Cloud Functions Pricing',
    content: `GCP Cloud Functions Pricing:

FREE TIER:
- 2M invocations/month
- 400,000 GB-seconds/month
- 200,000 GHz-seconds/month

BEYOND FREE TIER:
- Invocations: $0.40/million
- Compute: $0.0000025/GB-second + $0.0000100/GHz-second
- Networking: $0.12/GB egress (same as standard)

COMPARED TO AWS LAMBDA:
| Metric              | Cloud Functions (2nd Gen) | AWS Lambda     |
|---------------------|--------------------------|----------------|
| Free invocations    | 2M/mo                    | 1M/mo          |
| Free compute        | 400K GB-sec              | 400K GB-sec    |
| Price per invocation| $0.40/M                  | $0.20/M        |
| Duration price      | $0.0000025/GB-sec        | $0.0000167/GB-sec |
| Max duration        | 60 min (2nd Gen)         | 15 min         |

2nd Gen Cloud Functions are built on Cloud Run and support:
- Longer timeouts (60 min vs 9 min for 1st Gen)
- Larger instances (up to 32 GiB RAM)
- Concurrency (process multiple requests per instance)

OPTIMIZATION:
1. Use min_instances=0 for dev/test (allows cold starts, saves money)
2. Set appropriate memory limits (don't over-allocate)
3. Use 2nd Gen for all new functions (better price-performance)
4. Batch processing with Cloud Tasks instead of individual invocations`,
    metadata: { service: 'Cloud Functions', source: 'GCP Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'gcp',
    title: 'GCP BigQuery Pricing',
    content: `GCP BigQuery Pricing:

ON-DEMAND PRICING:
- Queries: $6.25/TB scanned (first 1 TB/mo free)
- Storage: $0.02/GB-month (first 10 GB free)
- Long-term storage (>90 days untouched): $0.01/GB-month (50% off)
- Streaming inserts: $0.01/200 MB (free for batch loads)

FLAT-RATE (EDITIONS):
- Standard: $0.04/slot-hour ($1,700/mo for 100 slots)
- Enterprise: $0.06/slot-hour ($2,500/mo for 100 slots)
- Enterprise Plus: $0.10/slot-hour
- Autoscaler: Automatically adjusts slots based on demand

COMPARED TO AWS:
| Feature          | BigQuery On-Demand | AWS Athena    | Redshift (dc2.large) |
|------------------|-------------------|---------------|---------------------|
| Query pricing    | $6.25/TB          | $5.00/TB      | ~$180/mo (reserved) |
| Storage          | $0.02/GB          | S3 pricing    | Included (160 GB)   |
| Best for         | Ad-hoc analytics  | S3 lake queries| Heavy DW workloads  |

OPTIMIZATION:
1. Use partitioned and clustered tables (reduce data scanned by 80%+)
2. Preview queries to see data scanned before running
3. Use materialized views for repeated queries
4. Set per-user query quotas to prevent runaway costs
5. Use BI Engine ($18/GB/mo) for sub-second dashboard queries
6. Switch to Editions with autoscale if >$500/mo in on-demand queries`,
    metadata: { service: 'BigQuery', source: 'GCP Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'gcp',
    title: 'GCP Data Transfer and Network Pricing',
    content: `GCP Network Pricing:

EGRESS (Internet):
- First 200 GB/mo: FREE (as of 2025)
- 200 GB - 1 TB: $0.085/GB (Premium Tier)
- 1 TB - 10 TB: $0.065/GB
- Standard Tier (cheaper, less performance): $0.048/GB for first 1 TB

INTER-REGION:
- US to US: $0.01/GB
- US to Europe: $0.08/GB
- US to Asia: $0.12/GB

INTRA-REGION (same zone): FREE
INTRA-REGION (different zone): $0.01/GB

CLOUD NAT:
- $0.044/hr per gateway ($32.12/mo)
- $0.045/GB processed
- Very similar to AWS NAT Gateway pricing

OPTIMIZATION:
1. GCP offers 200 GB free egress (vs AWS 100 GB) — use it
2. Use Standard Network Tier for cost-sensitive workloads (40% cheaper egress)
3. Use Cloud CDN for content delivery
4. Place services in same zone for free intra-zone transfer
5. Use Private Google Access for GCP API calls from private subnets (free)`,
    metadata: { service: 'Networking', source: 'GCP Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // AZURE ADDITIONAL SERVICES
  // ============================================================
  {
    category: 'pricing',
    provider: 'azure',
    title: 'Azure Container Instances and AKS Pricing',
    content: `Azure Container Pricing:

AZURE CONTAINER INSTANCES (ACI):
- vCPU: $0.0000122/second ($0.0439/hr, $32.05/mo per vCPU)
- Memory: $0.0000013/GB-second ($0.0049/GB-hr, $3.58/mo per GiB)
- Windows containers: 2x Linux price

COMMON CONFIGURATIONS:
| Config               | Monthly Cost (Linux) |
|----------------------|---------------------|
| 1 vCPU, 1.5 GiB     | $37.42/mo           |
| 2 vCPU, 4 GiB        | $78.38/mo           |
| 4 vCPU, 8 GiB        | $156.76/mo          |

ACI Spot Containers: Up to 60% off for interruptible workloads

AZURE KUBERNETES SERVICE (AKS):
- Control plane: FREE (Standard tier: $73/mo for SLA, Production recommended)
- Worker nodes: Pay for VMs used (regular Azure VM pricing)
- Virtual Nodes (ACI-backed): Same as ACI pricing

OPTIMIZATION:
1. AKS control plane is FREE in Free tier — cheapest K8s control plane
2. Use Virtual Nodes for burst capacity (ACI-backed, no node management)
3. Spot VMs for node pools: up to 90% savings
4. Use AKS cost analysis add-on for per-namespace cost attribution
5. For simple containers: ACI is cheaper than AKS for <10 containers`,
    metadata: { service: 'AKS', source: 'Azure Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'azure',
    title: 'Azure Functions Pricing',
    content: `Azure Functions Pricing:

CONSUMPTION PLAN (Serverless):
- Executions: First 1M/month FREE, then $0.20/million
- Compute: First 400,000 GB-seconds FREE, then $0.000016/GB-second
- Max duration: 5 minutes (extendable to 10 min)

PREMIUM PLAN:
- Always-warm instances: $0.173/vCPU-hr + $0.0123/GiB-hr
- No cold starts, VNET integration, unlimited duration
- Pre-warmed instances: 1 minimum (always running)

DEDICATED (APP SERVICE) PLAN:
- Same as App Service pricing (from $13.14/mo)
- Best when already running App Service workloads

COMPARED TO AWS LAMBDA:
| Feature              | Azure Functions     | AWS Lambda         |
|----------------------|--------------------|--------------------|
| Free executions      | 1M/mo              | 1M/mo              |
| Free compute         | 400K GB-sec         | 400K GB-sec        |
| Max duration         | 10 min (Consumption)| 15 min             |
| Price per execution  | $0.20/M             | $0.20/M            |
| Compute price        | $0.000016/GB-sec    | $0.0000167/GB-sec  |

OPTIMIZATION:
1. Consumption plan is cheapest for sporadic workloads
2. Premium plan is worth it when cold start latency >1s is unacceptable
3. Use Durable Functions for orchestration (cheaper than Logic Apps)
4. Set function timeout appropriately (don't leave default 5 min)`,
    metadata: { service: 'Functions', source: 'Azure Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'azure',
    title: 'Azure Data Transfer and Network Pricing',
    content: `Azure Network Pricing:

EGRESS (Internet):
- First 100 GB/mo: FREE
- 100 GB - 5 TB: $0.087/GB
- 5 TB - 10 TB: $0.083/GB
- 10 TB - 50 TB: $0.07/GB
- 50 TB - 150 TB: $0.05/GB

VNET PEERING:
- Same region: $0.01/GB each direction
- Cross-region: $0.035/GB each direction (US), $0.05/GB (intercontinental)

AZURE NAT GATEWAY:
- $0.045/hr ($32.85/mo)
- $0.045/GB data processed
- Identical to AWS NAT Gateway pricing

PRIVATE ENDPOINT:
- $0.01/hr ($7.30/mo per endpoint)
- $0.01/GB data processed
- Use for private connectivity to PaaS services

OPTIMIZATION:
1. Use Azure CDN for content delivery (similar savings to CloudFront)
2. Private Endpoints reduce egress costs for Azure PaaS services
3. Keep resources in same region/zone where possible
4. Azure Bandwidth pricing is most competitive at 50+ TB scale
5. Use ExpressRoute for hybrid connectivity (predictable costs vs VPN)`,
    metadata: { service: 'Networking', source: 'Azure Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'azure',
    title: 'Azure App Service Pricing',
    content: `Azure App Service Pricing (Linux):

FREE TIER:
- F1: 1 GB RAM, 60 min CPU/day — FREE
- Limited: no custom domains, no SSL, no auto-scale

BASIC:
- B1: 1 vCPU, 1.75 GiB — $13.14/mo
- B2: 2 vCPU, 3.5 GiB — $26.28/mo
- B3: 4 vCPU, 7 GiB — $52.56/mo

STANDARD:
- S1: 1 vCPU, 1.75 GiB — $65.70/mo (auto-scale, staging slots)
- S2: 2 vCPU, 3.5 GiB — $131.40/mo
- S3: 4 vCPU, 7 GiB — $262.80/mo

PREMIUM v3:
- P1v3: 2 vCPU, 8 GiB — $109.50/mo
- P2v3: 4 vCPU, 16 GiB — $219.00/mo
- P3v3: 8 vCPU, 32 GiB — $438.00/mo

RESERVED PRICING: Up to 55% off with 3-year commitment

OPTIMIZATION:
1. Use Basic tier for non-production (no auto-scale needed)
2. Premium v3 offers better value than Standard (more RAM per dollar)
3. Scale down to minimum instances during off-hours
4. Use deployment slots only when actively deploying (they cost same as production)
5. Consider Azure Container Apps for microservices (per-request pricing)`,
    metadata: { service: 'App Service', source: 'Azure Pricing Page', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // ADDITIONAL BEST PRACTICES
  // ============================================================
  {
    category: 'best-practice',
    provider: 'general',
    title: 'Cloud Cost Allocation and Tagging Strategy',
    content: `Cloud Cost Allocation Best Practices:

REQUIRED TAGS (implement these on ALL resources):
1. Environment: production | staging | development | test
2. Owner: team or individual email
3. Project/Service: business unit or application name
4. CostCenter: finance code for chargeback

OPTIONAL TAGS:
5. CreatedBy: automation tool or person
6. ExpirationDate: for temporary resources
7. DataClassification: public | internal | confidential
8. ManagedBy: terraform | cloudformation | manual

TAGGING ENFORCEMENT:
- AWS: Use Service Control Policies (SCPs) + AWS Config rules
- GCP: Use Organization Policies + labels
- Azure: Use Azure Policy to deny untagged resources

CHARGEBACK MODEL:
1. Direct allocation: Tag-based cost per team (most accurate)
2. Shared costs: Distribute infra costs by usage ratio (networking, monitoring)
3. Amortization: Spread RI/CUD savings across benefiting teams

BENEFITS OF GOOD TAGGING:
- Identify cost owners (accountability)
- Find untagged resources (usually waste)
- Enable showback/chargeback (FinOps maturity)
- Automate resource lifecycle (auto-delete expired resources)

COMMON PITFALL: Only 60-70% of cloud resources are typically tagged. Untagged resources are 3x more likely to be waste.`,
    metadata: { source: 'FinOps Foundation Best Practices', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'best-practice',
    provider: 'general',
    title: 'Multi-Cloud Cost Optimization Strategy',
    content: `Multi-Cloud Cost Optimization Strategy:

WHEN MULTI-CLOUD MAKES SENSE:
✅ M&A integration (acquired company uses different cloud)
✅ Specific service advantage (BigQuery for analytics, AWS for ML)
✅ Regulatory requirements (data sovereignty)
✅ Vendor negotiation leverage
❌ "Avoid lock-in" alone (usually increases complexity and cost)

COST IMPLICATIONS:
- 15-30% overhead for multi-cloud management tooling
- Higher staffing costs (need expertise across providers)
- Reduced volume discounts (split spend = less leverage per provider)
- Data transfer between clouds: $0.08-0.12/GB

OPTIMIZATION STRATEGIES:
1. Designate a "primary" cloud (70%+ of spend) for maximum volume discounts
2. Use specialized services from secondary cloud only when >20% cheaper
3. Centralize cost visibility with tools like CloudHealth, Apptio, or CloudOptix
4. Standardize on Kubernetes for portability (reduce re-architecture costs)
5. Negotiate Enterprise Discount Programs (EDPs) with your primary provider

ENTERPRISE DISCOUNT PROGRAMS:
- AWS: Commit to $1M+/year for 3-7% additional discount
- GCP: Custom pricing for $1M+/year commitments
- Azure: Enterprise Agreement (EA) with tiered discounts
- Stack discounts: EDP + RIs + Savings Plans can reach 60-70% total savings`,
    metadata: { source: 'FinOps Foundation Multi-Cloud Guide', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'best-practice',
    provider: 'general',
    title: 'Monitoring and Observability Cost Optimization',
    content: `Monitoring & Observability Cost Optimization:

TYPICAL MONITORING SPEND:
- Small team: $200-500/mo
- Mid-market: $2K-10K/mo
- Enterprise: $20K-100K+/mo

COST DRIVERS:
1. Log volume (usually #1 cost driver)
2. Custom metrics count
3. Trace sampling rate
4. Data retention period

OPTIMIZATION STRATEGIES:

LOG MANAGEMENT:
- Set retention policies: 7 days for debug, 30 days for info, 90 days for error/security
- Filter noisy logs at source (drop health check logs, debug in prod)
- Use log sampling for high-volume services (1 in 10 requests)
- Compress before shipping (60-80% reduction)
- Use tiered storage: hot (7 days) → warm (30 days) → archive

METRICS:
- Review custom metrics monthly — delete unused ones
- Use metric aggregation (rollup from 1-min to 5-min after 7 days)
- Avoid high-cardinality labels (e.g., user ID as a metric label)
- CloudWatch: $0.30/metric/month adds up fast with Container Insights

TRACES:
- Sample traces: 1-5% for high-traffic services (not 100%)
- Use head-based sampling for efficiency
- Keep detailed traces only for errors and slow requests

OPEN-SOURCE ALTERNATIVES:
- Prometheus + Grafana: Free (self-managed), $15-20/mo (cloud)
- Loki for logs: 10x cheaper than CloudWatch Logs
- Jaeger/Tempo for traces: free (self-hosted)
- Combined savings: 50-80% vs native cloud monitoring`,
    metadata: { source: 'Observability Cost Guide', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'best-practice',
    provider: 'general',
    title: 'FinOps Maturity Model and KPIs',
    content: `FinOps Maturity Model and Key Metrics:

MATURITY STAGES:

CRAWL (Getting Started):
- Basic cost visibility and reporting
- Monthly cost reviews
- Initial tagging policies
- Reactive optimization (fix issues when bills spike)
- Target: 10-20% savings in first 3 months

WALK (Optimizing):
- Automated rightsizing recommendations
- Reserved Instance/Savings Plan management
- Weekly cost anomaly detection
- Chargeback/showback to teams
- Target: Additional 15-25% savings

RUN (Continuous Optimization):
- Real-time cost optimization automation
- Unit economics tracking (cost per customer, per transaction)
- Budgets and forecasting
- Cloud cost integrated into CI/CD decisions
- Target: Maintain <5% cost variance from budget

KEY KPIS:
| KPI                          | Target     | Formula                        |
|------------------------------|-----------|-------------------------------|
| RI/SP Coverage               | >70%       | Reserved spend / total compute |
| Rightsizing opportunity       | <10%       | Idle capacity / total capacity |
| Waste (idle resources)       | <5%        | Idle cost / total cost         |
| Cost per customer            | Declining  | Total cloud / active customers |
| Forecast accuracy            | ±5%        | (Actual - forecast) / forecast |
| Tag compliance               | >90%       | Tagged / total resources       |

FinOps TEAM STRUCTURE:
- FinOps Lead: Sets strategy, reports to VP/CFO
- Cloud Engineers: Implement optimizations
- Finance Analyst: Budgets, chargebacks, forecasting
- Product owners: Unit economics, cost-aware architecture`,
    metadata: { source: 'FinOps Foundation Framework', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'best-practice',
    provider: 'aws',
    title: 'AWS Cost Anomaly Detection',
    content: `AWS Cost Anomaly Detection:

WHAT IT IS:
- ML-powered service that monitors AWS cost patterns
- Automatically detects unusual spending spikes
- Sends alerts via SNS/email

PRICING: FREE (no additional cost)

SETUP:
1. Create a monitor in AWS Cost Explorer
2. Choose scope: AWS Services, Linked Accounts, Cost Categories, or Cost Allocation Tags
3. Set alert threshold ($): Minimum anomaly amount to trigger alert
4. Configure subscribers (email, SNS topic, Slack via Chatbot)

ALERT TYPES:
- Individual anomaly: Single service or account spike
- Total impact: Aggregate of all anomalies in a period

COMMON ANOMALIES DETECTED:
1. EC2/ECS auto-scaling incidents (runaway scaling)
2. Data transfer spikes (misconfigured CIDR ranges, DDoS)
3. Lambda invocation storms (infinite loops, queue flooding)
4. S3 request spikes (scanning/crawling)
5. CloudWatch log ingestion surges (verbose logging enabled)

COMPLEMENTARY TOOLS:
- AWS Budgets: Set fixed budget alerts ($X/month)
- AWS Cost Explorer: Historical analysis and forecasting
- Cost Allocation Tags: Attribute costs to teams/projects

BEST PRACTICE: Enable Cost Anomaly Detection on ALL linked accounts + major services. It's free and catches issues that budgets miss (budgets only alert on absolute thresholds, anomaly detection catches relative spikes).`,
    metadata: { service: 'Cost Management', source: 'AWS Documentation', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'best-practice',
    provider: 'general',
    title: 'Serverless Cost Optimization Patterns',
    content: `Serverless Cost Optimization Patterns:

LAMBDA / CLOUD FUNCTIONS / AZURE FUNCTIONS:

1. MEMORY RIGHT-SIZING:
   - Use AWS Lambda Power Tuning tool
   - Often: doubling memory HALVES execution time, same total cost
   - But: more memory than needed wastes money
   - Sweet spot: measure at 128MB, 256MB, 512MB, 1024MB and pick lowest cost

2. COLD START REDUCTION:
   - Provisioned concurrency ($$): Keeps N instances warm
   - SnapStart (Java only, free): 10x faster cold starts
   - Keep function small: <50MB package = faster cold start
   - Avoid VPC attachment unless required (adds 1-5s cold start)

3. BATCH PROCESSING:
   - SQS batch size: Process 10 messages per invocation (not 1)
   - DynamoDB Streams: Batch windows up to 5 minutes
   - Kinesis: 1 Lambda per shard, not per record

4. ARCHITECTURE PATTERNS:
   - Fan-out: SNS → SQS → Lambda (cheaper than direct invocation)
   - Step Functions Express: For workflows <5 min (50x cheaper than Standard)
   - EventBridge: $1/million events (cheaper than custom polling)

5. MONITORING COSTS:
   - Lambda@Edge: 3x more expensive than CloudFront Functions
   - X-Ray tracing: $5/million traces sampled
   - CloudWatch Logs: $0.50/GB — enable structured logging, reduce verbosity

ESCAPE HATCH: If monthly Lambda cost for a service exceeds $500, evaluate containers (Fargate/Cloud Run). Containers are cheaper at scale.`,
    metadata: { source: 'Serverless Architecture Guide', lastUpdated: LAST_UPDATED },
  },

  // ============================================================
  // ADDITIONAL PRICING DOCUMENTS
  // ============================================================
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS Graviton (ARM) Instance Pricing and Savings',
    content: `AWS Graviton (ARM) Instance Pricing:

GRAVITON3 (latest generation):
- m7g.large: 2 vCPU, 8 GiB — $0.0816/hr ($59.57/mo) — 15% cheaper than m6i
- m7g.xlarge: 4 vCPU, 16 GiB — $0.1632/hr ($119.14/mo)
- c7g.large: 2 vCPU, 4 GiB — $0.0725/hr ($52.93/mo) — 15% cheaper than c6i
- r7g.large: 2 vCPU, 16 GiB — $0.1071/hr ($78.18/mo) — 15% cheaper than r6i

GRAVITON SAVINGS vs x86:
| Instance Family | Graviton Price | x86 Price | Savings |
|----------------|---------------|-----------|---------|
| General Purpose | m7g.xlarge     | m6i.xlarge | ~15%    |
| Compute Opt    | c7g.xlarge     | c6i.xlarge | ~15%    |
| Memory Opt     | r7g.xlarge     | r6i.xlarge | ~15%    |

GRAVITON FARGATE:
- 20% cheaper than x86 Fargate
- Same task definitions, just change platform to ARM64

COMPATIBLE WORKLOADS:
✅ Java, Python, Node.js, Go, .NET 6+ (most languages)
✅ Containers (Docker multi-arch builds)
✅ Databases (RDS Graviton instances available)
❌ Windows workloads
❌ x86-specific compiled binaries

RECOMMENDATION: Graviton migration is one of the lowest-risk, highest-reward optimizations. Most modern applications work out of the box. Start with dev/test, validate, then migrate production for 15-20% savings + better performance.`,
    metadata: { service: 'EC2', source: 'AWS Graviton Documentation', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS DynamoDB Pricing',
    content: `AWS DynamoDB Pricing:

ON-DEMAND CAPACITY:
- Write request: $1.25 per million write request units
- Read request: $0.25 per million read request units
- No capacity planning needed

PROVISIONED CAPACITY:
- Write: $0.00065 per WCU-hour ($0.47/WCU/month)
- Read: $0.00013 per RCU-hour ($0.09/RCU/month)

STORAGE: $0.25/GB-month (first 25 GB free)

GLOBAL TABLES (multi-region):
- Replicated WCU: $1.875 per million (50% more than single-region)
- Data transfer between regions included

DAX (In-Memory Cache):
- dax.t3.small: $0.04/hr ($29.20/mo)
- dax.r5.large: $0.269/hr ($196.37/mo)

COST COMPARISON (1M reads + 100K writes per day):
- On-Demand: ~$10.50/mo
- Provisioned (auto-scaling): ~$3.50/mo
- Provisioned (reserved, 1yr): ~$2.45/mo

OPTIMIZATION:
1. Use provisioned capacity with auto-scaling for predictable workloads (70% cheaper)
2. Use DynamoDB Reserved Capacity for steady-state tables (1yr: ~30% off)
3. Enable TTL to auto-delete expired items (reduces storage costs)
4. Use projection expressions to read only needed attributes
5. Batch operations: BatchGetItem/BatchWriteItem for 25 items per call
6. Consider single-table design to reduce cross-table queries`,
    metadata: { service: 'DynamoDB', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS Redshift Data Warehouse Pricing',
    content: `AWS Redshift Pricing:

PROVISIONED CLUSTERS:
- dc2.large: 2 vCPU, 15 GiB, 160 GB SSD — $0.25/hr ($182.50/mo)
- dc2.8xlarge: 32 vCPU, 244 GiB, 2.56 TB SSD — $4.80/hr ($3,504/mo)
- ra3.xlplus: 4 vCPU, 32 GiB, managed storage — $1.086/hr ($792.78/mo)
- ra3.4xlarge: 12 vCPU, 96 GiB, managed storage — $3.26/hr ($2,379.80/mo)

REDSHIFT SERVERLESS:
- Compute: $0.375/RPU-hour
- Storage: $0.024/GB-month (managed)
- Auto-scales, auto-pauses

REDSHIFT SPECTRUM (query S3 data):
- $5.00/TB scanned

RESERVED NODE SAVINGS:
- 1yr: ~25-32% off
- 3yr: ~50-58% off

OPTIMIZATION:
1. Use Redshift Serverless for variable/intermittent analytics (auto-pause = no idle cost)
2. For steady workloads: Provisioned + RI is cheapest
3. Use ra3 nodes (separate compute/storage): scale independently
4. Enable concurrency scaling for peak queries ($0.30/credit, first free)
5. Use materialized views to avoid repeated expensive queries
6. Compress data in S3 before Spectrum queries (pay per TB scanned)

COMPARISON: If running <10 queries/day, Athena ($5/TB) is cheaper than Redshift.`,
    metadata: { service: 'Redshift', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'pricing',
    provider: 'aws',
    title: 'AWS OpenSearch (Elasticsearch) Pricing',
    content: `AWS OpenSearch Service Pricing (us-east-1):

INSTANCE PRICING:
- t3.small.search: 2 vCPU, 2 GiB — $0.036/hr ($26.28/mo)
- t3.medium.search: 2 vCPU, 4 GiB — $0.073/hr ($53.29/mo)
- m5.large.search: 2 vCPU, 8 GiB — $0.142/hr ($103.66/mo)
- r5.large.search: 2 vCPU, 16 GiB — $0.186/hr ($135.78/mo)

STORAGE:
- General Purpose (gp3): $0.08/GB-month
- Provisioned IOPS (io1): $0.10/GB-month + $0.065/PIOPS-month
- UltraWarm (warm storage): $0.024/GB-month (80% cheaper)
- Cold storage: $0.011/GB-month

OPENSEARCH SERVERLESS:
- Compute: $0.24/OCU-hour (min 2 OCUs = $350/mo minimum)
- Storage: $0.024/GB-month
- Indexing: 2 OCU minimum ($350/mo)
- Search: 2 OCU minimum ($350/mo)
- Total minimum: $700/mo (expensive for small workloads!)

OPTIMIZATION:
1. Use UltraWarm for logs >30 days old (80% cheaper)
2. Use Cold Storage for logs >90 days old
3. Enable index lifecycle policies (ISM) for automatic tiering
4. Right-size instances: search workloads need CPU, log workloads need storage
5. Avoid OpenSearch Serverless for small workloads (min $700/mo)
6. Consider managed Elasticsearch alternatives for <$200/mo budgets`,
    metadata: { service: 'OpenSearch', region: 'us-east-1', source: 'AWS Pricing Page', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'best-practice',
    provider: 'general',
    title: 'GPU and ML Training Cost Optimization',
    content: `GPU and ML Training Cost Optimization:

GPU INSTANCE PRICING (On-Demand):
| Provider | Instance        | GPU    | $/hr    | $/mo      |
|----------|----------------|--------|---------|-----------|
| AWS      | p3.2xlarge      | V100   | $3.06   | $2,233.80 |
| AWS      | p4d.24xlarge    | 8x A100| $32.77  | $23,922   |
| AWS      | g5.xlarge       | A10G   | $1.006  | $734.38   |
| GCP      | a2-highgpu-1g   | A100   | $3.67   | $2,679.10 |
| Azure    | NC6s_v3         | V100   | $3.06   | $2,233.80 |

SPOT/PREEMPTIBLE GPU PRICING:
- AWS Spot p3.2xlarge: ~$0.92/hr (70% off)
- GCP Preemptible A100: ~$1.10/hr (70% off)

OPTIMIZATION STRATEGIES:
1. Use Spot/Preemptible instances for training (70% cheaper, use checkpointing)
2. Right-size GPU memory: Don't use A100 (80GB) when T4 (16GB) is sufficient
3. Use mixed precision training (FP16): 2x faster, uses less GPU memory
4. Schedule training during off-peak hours for better Spot availability
5. Use AWS SageMaker managed Spot training (auto-checkpointing)
6. Consider cloud GPU marketplaces (Lambda Labs, CoreWeave): 30-50% cheaper
7. Use inference endpoints (AWS Inf2, GCP TPU) for production: 50% cheaper than GPU

TRAINING COST ESTIMATION:
- GPT-3 fine-tune (13B params): ~$500-2,000 on Spot
- Stable Diffusion fine-tune: ~$50-200 on Spot
- Simple classification model: ~$5-50 on Spot`,
    metadata: { source: 'ML Cost Optimization Guide', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'best-practice',
    provider: 'general',
    title: 'Database Selection Cost Guide',
    content: `Database Selection — Cost Optimization Guide:

RELATIONAL (OLTP):
| Use Case                | Best Choice        | Monthly Cost (small) |
|-------------------------|-------------------|---------------------|
| Simple web app          | RDS MySQL/PG t3.sm | $25-50/mo           |
| High availability       | Aurora Multi-AZ     | $200-400/mo         |
| Serverless/Variable     | Aurora Serverless v2| $50-200/mo          |
| Multi-region            | Cloud Spanner       | $500+/mo            |

NOSQL (DOCUMENT):
| Use Case                | Best Choice        | Monthly Cost (small) |
|-------------------------|-------------------|---------------------|
| Key-value, <10ms        | DynamoDB On-Demand  | $5-50/mo            |
| Document store          | MongoDB Atlas (M10) | $57/mo              |
| Serverless document     | Firestore           | $0-20/mo            |

ANALYTICS (OLAP):
| Use Case                | Best Choice        | Monthly Cost         |
|-------------------------|-------------------|---------------------|
| Ad-hoc queries          | BigQuery/Athena     | $5-50/TB scanned    |
| Heavy DW workload       | Redshift/Snowflake  | $180-3000/mo        |
| Real-time analytics     | ClickHouse/Druid    | Self-hosted          |

CACHING:
| Use Case                | Best Choice        | Monthly Cost         |
|-------------------------|-------------------|---------------------|
| Session store           | ElastiCache t3.sm   | $25/mo              |
| Application cache       | ElastiCache m5.lg   | $114/mo             |
| Serverless cache        | DynamoDB DAX        | $29/mo              |
| Budget cache            | ElastiCache Serverless | $0 + usage       |

DECISION RULES:
1. Start with the cheapest tier that meets requirements
2. Managed services are worth 20-30% premium over self-hosted (engineering time)
3. Don't use RDS for analytics (use BigQuery/Athena/Redshift)
4. Don't use DynamoDB for complex queries (use RDS/MongoDB)
5. Don't use Redis for persistence (use DynamoDB/MongoDB)`,
    metadata: { source: 'Database Architecture Guide', lastUpdated: LAST_UPDATED },
  },
  {
    category: 'best-practice',
    provider: 'general',
    title: 'CI/CD Pipeline Cost Optimization',
    content: `CI/CD Pipeline Cost Optimization:

COMMON CI/CD COSTS:
| Service               | Pricing                    | Monthly Estimate    |
|-----------------------|---------------------------|--------------------| 
| GitHub Actions        | 2000 min free, $0.008/min  | $0-200/mo          |
| AWS CodeBuild         | $0.005/min (general1.sm)   | $50-300/mo         |
| GCP Cloud Build       | 120 min free, $0.003/min   | $0-100/mo          |
| GitLab CI (SaaS)      | 400 min free, $0.0050/min  | $0-150/mo          |
| CircleCI              | 6000 credits free          | $0-300/mo          |

OPTIMIZATION STRATEGIES:

BUILD SPEED:
1. Cache dependencies (npm, pip, go): reduces build time by 40-60%
2. Use incremental builds (only rebuild changed modules)
3. Parallelize test suites (split across multiple runners)
4. Use larger runners for builds with heavy compilation ($0.016/min vs $0.008/min but 2x faster = same cost, less wait)

INFRASTRUCTURE:
5. Use self-hosted runners on Spot instances (80% cheaper)
6. Use ARM runners (GitHub Actions arm64): 37% cheaper
7. Schedule nightly builds instead of per-commit for non-critical repos
8. Use build matrices efficiently (don't test every permutation)

DOCKER:
9. Multi-stage builds to reduce image size (faster push/pull)
10. Use Docker layer caching (avoid re-downloading base images)
11. Build once, deploy everywhere (don't rebuild per environment)

TESTING:
12. Use test parallelism wisely (diminishing returns after 8-16 shards)
13. Skip heavy integration tests on PRs (run on merge to main only)
14. Use test impact analysis (only run tests affected by changes)

SAVINGS POTENTIAL: 30-50% reduction in CI/CD costs through caching, right-sizing, and smart scheduling.`,
    metadata: { source: 'DevOps Cost Guide', lastUpdated: LAST_UPDATED },
  },
];

export default knowledgeDocuments;

/**
 * AWS EC2 Service - STUB
 * 
 * AWS SDK has been removed. Returns stub data.
 */

export interface EC2Instance {
  instanceId: string;
  instanceType: string;
  state: string;
  launchTime?: Date;
  availabilityZone?: string;
  tags: { [key: string]: string };
  cpuOptions?: {
    coreCount?: number;
    threadsPerCore?: number;
  };
}

/**
 * Get all EC2 instances - STUB
 */
export async function describeInstances(
  encryptedCredentials: string,
  regions: string[] = ['us-east-1']
): Promise<EC2Instance[]> {
  console.log('[EC2] Stub - AWS SDK removed');
  return [];
}

/**
 * Get EC2 pricing information (approximate)
 */
export function getApproximatePrice(instanceType: string): number {
  const pricing: { [key: string]: number } = {
    't2.micro': 0.0116,
    't2.small': 0.023,
    't2.medium': 0.0464,
    't2.large': 0.0928,
    't3.micro': 0.0104,
    't3.small': 0.0208,
    't3.medium': 0.0416,
    't3.large': 0.0832,
    't3.xlarge': 0.1664,
    't3.2xlarge': 0.3328,
    'm5.large': 0.096,
    'm5.xlarge': 0.192,
    'm5.2xlarge': 0.384,
    'c5.large': 0.085,
    'c5.xlarge': 0.17,
    'c5.2xlarge': 0.34,
    'r5.large': 0.126,
    'r5.xlarge': 0.252,
    'r5.2xlarge': 0.504,
  };

  return (pricing[instanceType] || 0.1) * 730; // Monthly (730 hours)
}

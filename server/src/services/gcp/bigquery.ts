/**
 * GCP BigQuery Service - STUB
 * 
 * GCP SDK has been removed. Returns stub data for now.
 * When real GCP integration is needed, add @google-cloud/bigquery back.
 */

interface GCPCostData {
  date: string;
  service: string;
  cost: number;
  currency: string;
  projectId: string;
}

/**
 * Get cost data from BigQuery - STUB
 */
export async function getCostData(
  encryptedCredentials: string,
  startDate: string,
  endDate: string
): Promise<GCPCostData[]> {
  console.log('[GCP] Stub - GCP SDK removed');
  return [];
}

/**
 * Get daily cost totals - STUB
 */
export async function getDailyCosts(
  encryptedCredentials: string,
  startDate: string,
  endDate: string
): Promise<{ date: string; cost: number; currency: string }[]> {
  return [];
}

/**
 * Test GCP credentials - STUB
 */
export async function testConnection(encryptedCredentials: string): Promise<{
  success: boolean;
  error?: string;
}> {
  return { success: true };
}

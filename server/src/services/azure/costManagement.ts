/**
 * Azure Cost Management Service - STUB
 * 
 * Azure SDK has been removed. Returns stub data for now.
 * When real Azure integration is needed, add @azure/arm-costmanagement back.
 */

/**
 * Get daily cost totals - STUB
 */
export async function getDailyCosts(
  encryptedCredentials: string,
  startDate: string,
  endDate: string
): Promise<{ date: string; cost: number; currency: string }[]> {
  console.log('[Azure] Stub - Azure SDK removed');
  return [];
}

/**
 * Get cost data by service - STUB
 */
export async function getCostData(
  encryptedCredentials: string,
  startDate: string,
  endDate: string
): Promise<{ service: string; cost: number }[]> {
  console.log('[Azure] Stub getCostData - Azure SDK removed');
  return [];
}

/**
 * Test Azure credentials - STUB
 */
export async function testConnection(encryptedCredentials: string): Promise<{
  success: boolean;
  error?: string;
}> {
  return { success: true };
}


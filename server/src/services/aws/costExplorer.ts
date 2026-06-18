/**
 * AWS Cost Explorer Service - STUB
 * 
 * Returns stub data. Real cost data comes from mock JSON files.
 * AWS SDK has been removed — no direct AWS API calls.
 */

import { ICloudAccount } from '../../models/CloudAccount';

interface CostByService {
  service: string;
  cost: number;
  currency: string;
}

interface DailyCost {
  date: string;
  cost: number;
  services: CostByService[];
}

/**
 * Creates a stub AWS Cost Explorer client.
 */
export async function createCostExplorerClient(
  account: ICloudAccount
): Promise<any> {
  return {};
}

/**
 * Get cost and usage data - STUB
 */
export async function getCostAndUsage(
  client: any,
  startDate: string,
  endDate: string,
  granularity: string = 'DAILY',
): Promise<DailyCost[]> {
  console.log('[CostExplorer] Stub - returning empty data. Using mock JSON files instead.');
  return [];
}

/**
 * Get cost forecast - STUB
 */
export async function getCostForecast(
  client: any,
  startDate: string,
  endDate: string
): Promise<{ totalForecast: number; forecastByDay: { date: string; cost: number }[] }> {
  return { totalForecast: 0, forecastByDay: [] };
}

/**
 * Get Reserved Instance utilization - STUB
 */
export async function getReservationUtilization(
  client: any,
  startDate: string,
  endDate: string
): Promise<{
  utilizationPercentage: number;
  totalAmortizedFee: number;
  unusedCommitment: number;
}> {
  return { utilizationPercentage: 0, totalAmortizedFee: 0, unusedCommitment: 0 };
}

/**
 * Get Savings Plans utilization - STUB
 */
export async function getSavingsPlansUtilization(
  client: any,
  startDate: string,
  endDate: string
): Promise<{
  utilizationPercentage: number;
  totalCommitment: number;
  usedCommitment: number;
}> {
  return { utilizationPercentage: 0, totalCommitment: 0, usedCommitment: 0 };
}

/**
 * Test AWS credentials - STUB
 * For mock accounts, always returns success.
 */
export async function testConnection(encryptedCredentials: string): Promise<{
  success: boolean;
  error?: string;
}> {
  // Without AWS SDK, we just return success for mock accounts
  return { success: true };
}

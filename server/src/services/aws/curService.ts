/**
 * AWS Cost and Usage Reports (CUR) Service - STUB
 * 
 * AWS SDK has been removed. Mock data is read from local JSON files.
 * When real AWS integration is needed, add aws-sdk back as a dependency.
 */

import { ICloudAccount } from '../../models/CloudAccount';
import fs from 'fs';
import path from 'path';

interface CURCostItem {
  service: string;
  usageType: string;
  cost: number;
  usageQuantity: number;
  date: string;
  provider: string;
}

/**
 * List available CUR manifest files - STUB
 */
export async function listCURManifests(
  account: ICloudAccount
): Promise<string[]> {
  if (account.metadata?.isMock) {
    return ['mock-manifest.json'];
  }
  console.log('[CUR] No S3 client available. AWS SDK removed.');
  return [];
}

/**
 * Get cost data from CUR files
 * For mock accounts, reads from local JSON files.
 */
export async function getCURCostData(
  account: ICloudAccount,
  startDate: string,
  endDate: string
): Promise<CURCostItem[]> {
  if (account.metadata?.isMock) {
    return getMockCURDataFromJSON(startDate, endDate);
  }

  console.log('[CUR] Real AWS CUR not available (AWS SDK removed)');
  return [];
}

/**
 * Check if CUR is configured and data is available
 */
export async function checkCURStatus(
  account: ICloudAccount
): Promise<{
  configured: boolean;
  hasData: boolean;
  message: string;
}> {
  if (account.metadata?.isMock) {
    return {
      configured: true,
      hasData: true,
      message: 'Mock AWS account active.',
    };
  }

  return {
    configured: false,
    hasData: false,
    message: 'AWS SDK removed. Configure real CUR integration when needed.',
  };
}

/**
 * Read mock CUR cost data from the generated JSON file for testing
 */
function getMockCURDataFromJSON(startDate: string, endDate: string): CURCostItem[] {
  const dataPath = path.join(process.cwd(), 'data', 'mockCURData.json');
  if (!fs.existsSync(dataPath)) {
    console.warn(`Mock JSON data not found at ${dataPath}. Returning empty array.`);
    return [];
  }

  try {
    const fileContent = fs.readFileSync(dataPath, 'utf-8');
    const allData: CURCostItem[] = JSON.parse(fileContent);

    const start = new Date(startDate);
    start.setUTCHours(0, 0, 0, 0);

    const end = new Date(endDate);
    end.setUTCHours(23, 59, 59, 999);

    return allData.filter(item => {
      const itemDate = new Date(item.date);
      itemDate.setUTCHours(12, 0, 0, 0);
      return itemDate >= start && itemDate <= end;
    });
  } catch (error) {
    console.error('Error reading mock data JSON:', error);
    return [];
  }
}

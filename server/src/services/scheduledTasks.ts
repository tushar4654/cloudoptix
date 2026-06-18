/**
 * Scheduled Tasks Service
 *
 * Runs periodic background jobs:
 * 1. Daily recommendation generation (2 AM UTC)
 * 2. Weekly pricing sync from AWS Bulk API (Sunday 3 AM UTC)
 * 3. Monthly KB freshness check
 */

import cron from 'node-cron';
import User from '../models/User';
import Recommendation from '../models/Recommendation';
import CloudAccount from '../models/CloudAccount';
import { syncAwsPricing } from './ai/pricingSync';
import { syncKnowledgeBaseIfNeeded } from './ai/knowledgeSyncService';

let scheduledTasks: ReturnType<typeof cron.schedule>[] = [];

/**
 * Initialize all scheduled tasks.
 * Call this after MongoDB is connected.
 */
export function initScheduledTasks(): void {
  console.log('[Scheduler] Initializing scheduled tasks...');

  // 1. Daily: Check for stale recommendations (2 AM UTC)
  const dailyRecommendations = cron.schedule('0 2 * * *', async () => {
    console.log('[Scheduler] Running daily recommendation freshness check...');
    try {
      // Find users with cloud accounts who have no recent recommendations
      const usersWithAccounts = await CloudAccount.distinct('userId');
      let staleCount = 0;

      for (const userId of usersWithAccounts) {
        const latestRec = await Recommendation.findOne({ userId })
          .sort({ createdAt: -1 })
          .lean();

        if (!latestRec) {
          staleCount++;
          console.log(`[Scheduler] User ${userId} has no recommendations`);
          continue;
        }

        const daysSinceGenerated = (Date.now() - new Date(latestRec.createdAt as string | number | Date).getTime()) / (1000 * 60 * 60 * 24);
        if (daysSinceGenerated > 7) {
          staleCount++;
          console.log(`[Scheduler] User ${userId} recommendations are ${Math.round(daysSinceGenerated)} days old`);
        }
      }

      console.log(`[Scheduler] Daily check complete: ${staleCount}/${usersWithAccounts.length} users have stale/no recommendations`);
    } catch (error) {
      console.error('[Scheduler] Daily recommendation check failed:', error);
    }
  }, { timezone: 'UTC' });

  scheduledTasks.push(dailyRecommendations);

  // 2. Weekly: Sync live AWS pricing (Sunday 3 AM UTC)
  const weeklyPricingSync = cron.schedule('0 3 * * 0', async () => {
    console.log('[Scheduler] Running weekly AWS pricing sync...');
    try {
      const results = await syncAwsPricing(['us-east-1']);
      const successCount = results.filter(r => r.status === 'success').length;
      console.log(`[Scheduler] Pricing sync complete: ${successCount}/${results.length} services updated`);
    } catch (error) {
      console.error('[Scheduler] Weekly pricing sync failed:', error);
    }
  }, { timezone: 'UTC' });

  scheduledTasks.push(weeklyPricingSync);

  // 3. Monthly: KB freshness check (1st of month, 4 AM UTC)
  const monthlyKbCheck = cron.schedule('0 4 1 * *', async () => {
    console.log('[Scheduler] Running monthly KB freshness sync...');
    try {
      const result = await syncKnowledgeBaseIfNeeded();
      console.log(`[Scheduler] KB sync: ${result.action} (${result.docCount} docs)`);
    } catch (error) {
      console.error('[Scheduler] Monthly KB sync failed:', error);
    }
  }, { timezone: 'UTC' });

  scheduledTasks.push(monthlyKbCheck);

  console.log(`[Scheduler] ${scheduledTasks.length} tasks scheduled:`);
  console.log('  📅 Daily at 2 AM UTC — Recommendation freshness check');
  console.log('  📅 Sunday 3 AM UTC — AWS live pricing sync');
  console.log('  📅 1st of month 4 AM UTC — KB freshness check');
}

/**
 * Stop all scheduled tasks (for graceful shutdown).
 */
export function stopScheduledTasks(): void {
  for (const task of scheduledTasks) {
    task.stop();
  }
  scheduledTasks = [];
  console.log('[Scheduler] All scheduled tasks stopped');
}

/**
 * Get status of all scheduled tasks.
 */
export function getSchedulerStatus(): {
  tasks: { name: string; schedule: string; nextRun: string }[];
  active: boolean;
} {
  return {
    tasks: [
      { name: 'Recommendation Freshness Check', schedule: '0 2 * * * (daily)', nextRun: 'Next 2 AM UTC' },
      { name: 'AWS Live Pricing Sync', schedule: '0 3 * * 0 (weekly)', nextRun: 'Next Sunday 3 AM UTC' },
      { name: 'KB Freshness Check', schedule: '0 4 1 * * (monthly)', nextRun: '1st of next month 4 AM UTC' },
    ],
    active: scheduledTasks.length > 0,
  };
}

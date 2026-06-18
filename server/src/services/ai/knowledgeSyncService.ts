/**
 * Knowledge Base Sync Service
 * 
 * Manages knowledge base freshness:
 * 1. On startup: checks if KB needs re-seeding
 * 2. Provides admin API for manual KB management
 * 3. Tracks document freshness with metadata
 * 
 * Uses the existing curated KB (knowledgeBase.ts) as primary source,
 * with ability to add live-fetched pricing documents.
 */

import KnowledgeDocument from '../../models/KnowledgeDocument';
import { generateEmbedding } from './embeddings';
import { knowledgeDocuments, KnowledgeEntry } from './knowledgeBase';

const FRESHNESS_THRESHOLD_DAYS = 30; // Re-seed if data is older than 30 days

/**
 * Check if the knowledge base needs updating and sync if needed
 */
export async function syncKnowledgeBaseIfNeeded(): Promise<{
  action: 'skipped' | 'seeded' | 'updated';
  docCount: number;
}> {
  try {
    const existingCount = await KnowledgeDocument.countDocuments();

    if (existingCount === 0) {
      console.log('[KB Sync] No knowledge documents found. Seeding...');
      const count = await seedKnowledgeBase();
      return { action: 'seeded', docCount: count };
    }

    // Check freshness of existing docs
    const oldestDoc = await KnowledgeDocument.findOne()
      .sort({ 'metadata.lastUpdated': 1 })
      .lean();

    if (oldestDoc) {
      const lastUpdated = new Date(oldestDoc.metadata?.lastUpdated || 0);
      const daysSinceUpdate = (Date.now() - lastUpdated.getTime()) / (1000 * 60 * 60 * 24);

      if (daysSinceUpdate > FRESHNESS_THRESHOLD_DAYS) {
        console.log(`[KB Sync] Knowledge base is ${Math.round(daysSinceUpdate)} days old. Consider re-seeding.`);
      }
    }

    // Check if we have new documents in the codebase that aren't in the DB
    const dbTitles = await KnowledgeDocument.distinct('title');
    const dbTitleSet = new Set(dbTitles);
    const newDocs = knowledgeDocuments.filter(doc => !dbTitleSet.has(doc.title));

    if (newDocs.length > 0) {
      console.log(`[KB Sync] Found ${newDocs.length} new knowledge documents. Adding...`);
      let added = 0;
      for (const doc of newDocs) {
        try {
          const textToEmbed = `${doc.title}\n\n${doc.content}`;
          const embedding = await generateEmbedding(textToEmbed);
          await KnowledgeDocument.create({
            category: doc.category,
            provider: doc.provider,
            title: doc.title,
            content: doc.content,
            metadata: doc.metadata,
            embedding,
          });
          added++;
          // Rate limit
          await new Promise(resolve => setTimeout(resolve, 200));
        } catch (error) {
          console.error(`[KB Sync] Error adding doc "${doc.title}":`, error);
        }
      }
      console.log(`[KB Sync] Added ${added} new documents`);
      return { action: 'updated', docCount: existingCount + added };
    }

    console.log(`[KB Sync] Knowledge base is up to date (${existingCount} documents)`);
    return { action: 'skipped', docCount: existingCount };
  } catch (error) {
    console.error('[KB Sync] Error during sync:', error);
    return { action: 'skipped', docCount: 0 };
  }
}

/**
 * Full re-seed of the knowledge base from the curated source
 */
async function seedKnowledgeBase(): Promise<number> {
  let successCount = 0;

  for (let i = 0; i < knowledgeDocuments.length; i++) {
    const doc = knowledgeDocuments[i];
    try {
      const textToEmbed = `${doc.title}\n\n${doc.content}`;
      const embedding = await generateEmbedding(textToEmbed);
      await KnowledgeDocument.create({
        category: doc.category,
        provider: doc.provider,
        title: doc.title,
        content: doc.content,
        metadata: doc.metadata,
        embedding,
      });
      successCount++;
      // Rate limit
      if (i < knowledgeDocuments.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    } catch (error: any) {
      console.error(`[KB Sync] Error seeding "${doc.title}": ${error.message}`);
    }
  }

  console.log(`[KB Sync] Seeded ${successCount}/${knowledgeDocuments.length} documents`);
  return successCount;
}

/**
 * Add a single document to the knowledge base
 */
export async function addKnowledgeDocument(doc: {
  category: string;
  provider: string;
  title: string;
  content: string;
  metadata?: { service?: string; region?: string; source?: string };
}): Promise<{ success: boolean; id?: string; error?: string }> {
  try {
    // Check for duplicate title
    const existing = await KnowledgeDocument.findOne({ title: doc.title });
    if (existing) {
      // Update existing document
      const textToEmbed = `${doc.title}\n\n${doc.content}`;
      const embedding = await generateEmbedding(textToEmbed);
      existing.content = doc.content;
      existing.category = doc.category as any;
      existing.provider = doc.provider as any;
      existing.embedding = embedding;
      existing.metadata = {
        ...existing.metadata,
        ...doc.metadata,
        lastUpdated: new Date(),
        source: doc.metadata?.source || 'admin',
      };
      await existing.save();
      return { success: true, id: existing._id.toString() };
    }

    // Create new document
    const textToEmbed = `${doc.title}\n\n${doc.content}`;
    const embedding = await generateEmbedding(textToEmbed);
    const created = await KnowledgeDocument.create({
      ...doc,
      embedding,
      metadata: {
        ...doc.metadata,
        lastUpdated: new Date(),
        source: doc.metadata?.source || 'admin',
      },
    });
    return { success: true, id: created._id.toString() };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Get knowledge base overview with freshness info
 */
export async function getKnowledgeBaseOverview(): Promise<{
  totalDocs: number;
  byProvider: Record<string, number>;
  byCategory: Record<string, number>;
  oldestDoc: { title: string; lastUpdated: Date } | null;
  newestDoc: { title: string; lastUpdated: Date } | null;
}> {
  const [totalDocs, byProviderRaw, byCategoryRaw, oldest, newest] = await Promise.all([
    KnowledgeDocument.countDocuments(),
    KnowledgeDocument.aggregate([{ $group: { _id: '$provider', count: { $sum: 1 } } }]),
    KnowledgeDocument.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
    KnowledgeDocument.findOne().sort({ 'metadata.lastUpdated': 1 }).lean(),
    KnowledgeDocument.findOne().sort({ 'metadata.lastUpdated': -1 }).lean(),
  ]);

  const byProvider: Record<string, number> = {};
  for (const p of byProviderRaw) byProvider[p._id] = p.count;

  const byCategory: Record<string, number> = {};
  for (const c of byCategoryRaw) byCategory[c._id] = c.count;

  return {
    totalDocs,
    byProvider,
    byCategory,
    oldestDoc: oldest ? { title: oldest.title, lastUpdated: new Date(oldest.metadata?.lastUpdated || 0) } : null,
    newestDoc: newest ? { title: newest.title, lastUpdated: new Date(newest.metadata?.lastUpdated || 0) } : null,
  };
}

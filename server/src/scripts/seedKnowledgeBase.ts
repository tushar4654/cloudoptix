#!/usr/bin/env tsx
/**
 * Seed Knowledge Base Script
 * Generates embeddings for all knowledge documents and inserts them into MongoDB.
 * 
 * Usage: npx tsx src/scripts/seedKnowledgeBase.ts
 */

import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import KnowledgeDocument from '../models/KnowledgeDocument';
import { generateEmbedding } from '../services/ai/embeddings';
import knowledgeDocuments from '../services/ai/knowledgeBase';

const MONGODB_URI = process.env.MONGODB_URI || '';

async function seedKnowledgeBase() {
  console.log('🧠 CloudOptix Knowledge Base Seeder');
  console.log('====================================\n');

  if (!MONGODB_URI) {
    console.error('❌ MONGODB_URI not set in .env');
    process.exit(1);
  }

  // Connect to MongoDB
  console.log('📡 Connecting to MongoDB...');
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  // Check existing documents
  const existingCount = await KnowledgeDocument.countDocuments();
  if (existingCount > 0) {
    console.log(`⚠️  Found ${existingCount} existing knowledge documents.`);
    console.log('   Clearing existing documents...');
    await KnowledgeDocument.deleteMany({});
    console.log('   ✅ Cleared\n');
  }

  console.log(`📚 Processing ${knowledgeDocuments.length} knowledge documents...\n`);

  let successCount = 0;
  let errorCount = 0;

  for (let i = 0; i < knowledgeDocuments.length; i++) {
    const doc = knowledgeDocuments[i];
    const progress = `[${i + 1}/${knowledgeDocuments.length}]`;

    try {
      // Generate embedding from title + content
      const textToEmbed = `${doc.title}\n\n${doc.content}`;
      console.log(`${progress} Embedding: ${doc.title.slice(0, 60)}...`);

      const embedding = await generateEmbedding(textToEmbed);

      // Insert into MongoDB
      await KnowledgeDocument.create({
        category: doc.category,
        provider: doc.provider,
        title: doc.title,
        content: doc.content,
        metadata: doc.metadata,
        embedding,
      });

      successCount++;
      console.log(`  ✅ Stored (${embedding.length} dimensions)\n`);

      // Small delay between API calls to respect rate limits
      if (i < knowledgeDocuments.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    } catch (error: any) {
      errorCount++;
      console.error(`  ❌ Error: ${error.message}\n`);
    }
  }

  // Print summary
  console.log('\n====================================');
  console.log('📊 Seeding Summary');
  console.log('====================================');
  console.log(`✅ Successfully embedded: ${successCount}`);
  console.log(`❌ Errors: ${errorCount}`);
  console.log(`📦 Total in database: ${await KnowledgeDocument.countDocuments()}`);

  // Print breakdown by category and provider
  const byProvider = await KnowledgeDocument.aggregate([
    { $group: { _id: '$provider', count: { $sum: 1 } } },
  ]);
  const byCategory = await KnowledgeDocument.aggregate([
    { $group: { _id: '$category', count: { $sum: 1 } } },
  ]);

  console.log('\nBy Provider:');
  for (const p of byProvider) {
    console.log(`  ${p._id}: ${p.count} documents`);
  }

  console.log('\nBy Category:');
  for (const c of byCategory) {
    console.log(`  ${c._id}: ${c.count} documents`);
  }

  await mongoose.disconnect();
  console.log('\n✅ Done! Knowledge base seeded successfully.');
  process.exit(0);
}

seedKnowledgeBase().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});

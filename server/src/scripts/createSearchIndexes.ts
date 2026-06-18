#!/usr/bin/env tsx
/**
 * Create Search Indexes Script
 * Creates MongoDB Atlas Vector Search and Full-Text Search indexes
 * on the knowledgedocuments collection.
 *
 * Usage: npx tsx src/scripts/createSearchIndexes.ts
 */

import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI || '';

async function createSearchIndexes() {
  console.log('🔧 CloudOptix Search Index Creator');
  console.log('===================================\n');

  if (!MONGODB_URI) {
    console.error('❌ MONGODB_URI not set in .env');
    process.exit(1);
  }

  console.log('📡 Connecting to MongoDB...');
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  const db = mongoose.connection.db!;
  const collection = db.collection('knowledgedocuments');

  // List existing search indexes
  console.log('📋 Checking existing search indexes...');
  let existingIndexes: any[] = [];
  try {
    existingIndexes = await collection.listSearchIndexes().toArray();
    console.log(`   Found ${existingIndexes.length} existing search index(es)`);
    for (const idx of existingIndexes) {
      console.log(`   - ${idx.name} (type: ${idx.type}, status: ${idx.status})`);
    }
  } catch (e: any) {
    console.log('   ℹ️  Could not list search indexes (may not be supported on this tier)');
  }

  // 1. Create Vector Search Index
  const vectorIndexName = 'knowledge_vector_index';
  const hasVectorIndex = existingIndexes.some(idx => idx.name === vectorIndexName);

  if (!hasVectorIndex) {
    console.log(`\n🧲 Creating Vector Search index: ${vectorIndexName}...`);
    try {
      await collection.createSearchIndex({
        name: vectorIndexName,
        type: 'vectorSearch',
        definition: {
          fields: [
            {
              type: 'vector',
              path: 'embedding',
              numDimensions: 1536,
              similarity: 'cosine',
            },
            // Pre-filter fields
            {
              type: 'filter',
              path: 'provider',
            },
            {
              type: 'filter',
              path: 'category',
            },
            {
              type: 'filter',
              path: 'metadata.service',
            },
          ],
        },
      });
      console.log('   ✅ Vector Search index created!');
      console.log('   ⏳ Index will take 1-2 minutes to build on Atlas.');
    } catch (e: any) {
      if (e.message?.includes('already exists') || e.codeName === 'IndexAlreadyExists') {
        console.log('   ℹ️  Vector Search index already exists, skipping.');
      } else {
        console.error(`   ❌ Failed to create vector index: ${e.message}`);
        console.log('   💡 If on M0, you may need to create this manually in Atlas UI.');
      }
    }
  } else {
    console.log(`\n✅ Vector Search index "${vectorIndexName}" already exists.`);
  }

  // 2. Create Full-Text Search Index (BM25)
  const textIndexName = 'knowledge_text_index';
  const hasTextIndex = existingIndexes.some(idx => idx.name === textIndexName);

  if (!hasTextIndex) {
    console.log(`\n📝 Creating Full-Text Search index: ${textIndexName}...`);
    try {
      await collection.createSearchIndex({
        name: textIndexName,
        type: 'search',
        definition: {
          mappings: {
            dynamic: false,
            fields: {
              title: {
                type: 'string',
                analyzer: 'luceneStandard',
              },
              content: {
                type: 'string',
                analyzer: 'luceneStandard',
              },
              provider: {
                type: 'stringFacet',
              },
              category: {
                type: 'stringFacet',
              },
              'metadata.service': {
                type: 'string',
                analyzer: 'luceneKeyword',
              },
            },
          },
        },
      });
      console.log('   ✅ Full-Text Search index created!');
      console.log('   ⏳ Index will take 1-2 minutes to build on Atlas.');
    } catch (e: any) {
      if (e.message?.includes('already exists') || e.codeName === 'IndexAlreadyExists') {
        console.log('   ℹ️  Full-Text Search index already exists, skipping.');
      } else {
        console.error(`   ❌ Failed to create text index: ${e.message}`);
        console.log('   💡 If on M0, you may need to create this manually in Atlas UI.');
      }
    }
  } else {
    console.log(`\n✅ Full-Text Search index "${textIndexName}" already exists.`);
  }

  // Print document count
  const count = await collection.countDocuments();
  console.log(`\n📊 Knowledge base has ${count} documents.`);

  if (count === 0) {
    console.log('⚠️  No documents found! Run: npx tsx src/scripts/seedKnowledgeBase.ts');
  }

  await mongoose.disconnect();
  console.log('\n✅ Done!');
  process.exit(0);
}

createSearchIndexes().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});

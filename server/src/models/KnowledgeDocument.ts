import mongoose, { Schema, Document } from 'mongoose';

export type KnowledgeCategory = 'pricing' | 'best-practice' | 'architecture' | 'benchmark';
export type CloudProvider = 'aws' | 'gcp' | 'azure' | 'general';

export interface IKnowledgeDocument extends Document {
  category: KnowledgeCategory;
  provider: CloudProvider;
  title: string;
  content: string;
  metadata: {
    service?: string;
    region?: string;
    lastUpdated: Date;
    source: string;
  };
  embedding: number[];
  createdAt: Date;
  updatedAt: Date;
}

const knowledgeDocumentSchema = new Schema<IKnowledgeDocument>(
  {
    category: {
      type: String,
      enum: ['pricing', 'best-practice', 'architecture', 'benchmark'],
      required: true,
      index: true,
    },
    provider: {
      type: String,
      enum: ['aws', 'gcp', 'azure', 'general'],
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    metadata: {
      service: String,
      region: String,
      lastUpdated: {
        type: Date,
        default: () => new Date(),
      },
      source: {
        type: String,
        required: true,
      },
    },
    embedding: {
      type: [Number],
      required: true,
      select: false, // Don't return embeddings by default (large)
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for filtered searches
knowledgeDocumentSchema.index({ provider: 1, category: 1 });
knowledgeDocumentSchema.index({ 'metadata.service': 1 });

const KnowledgeDocument = mongoose.model<IKnowledgeDocument>(
  'KnowledgeDocument',
  knowledgeDocumentSchema
);

export default KnowledgeDocument;

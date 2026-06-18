import mongoose, { Schema, Document } from 'mongoose';

export interface IUserMemory extends Document {
  userId: string;
  fact: string;
  category: 'preference' | 'infrastructure' | 'budget' | 'behavior' | 'context';
  confidence: number;
  source: string; // which conversation extracted this
  createdAt: Date;
  lastUsed: Date;
  usageCount: number;
}

const UserMemorySchema = new Schema<IUserMemory>(
  {
    userId: { type: String, required: true, index: true },
    fact: { type: String, required: true },
    category: {
      type: String,
      enum: ['preference', 'infrastructure', 'budget', 'behavior', 'context'],
      default: 'context',
    },
    confidence: { type: Number, default: 0.8, min: 0, max: 1 },
    source: { type: String, default: '' },
    lastUsed: { type: Date, default: Date.now },
    usageCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Compound index for efficient retrieval
UserMemorySchema.index({ userId: 1, category: 1 });
// TTL index: auto-delete memories not used in 90 days
UserMemorySchema.index({ lastUsed: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export default mongoose.model<IUserMemory>('UserMemory', UserMemorySchema);

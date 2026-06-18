import mongoose, { Schema, Document } from 'mongoose';

export type RecommendationType = 'rightsizing' | 'unused' | 'commitment' | 'service-switch' | 'migration';
export type EffortLevel = 'low' | 'medium' | 'high';
export type RiskLevel = 'low' | 'medium' | 'high';
export type RecommendationStatus = 'active' | 'dismissed' | 'applied';

export interface IRecommendation extends Document {
  accountId: string;
  userId: string;
  type: RecommendationType;
  title: string;
  description: string;
  resourceId: string;
  resourceName: string;
  service: string;
  provider: 'aws' | 'gcp' | 'azure';
  currentCost: number;
  projectedCost: number;
  savings: number;
  savingsPercent: number;
  effort: EffortLevel;
  risk: RiskLevel;
  status: RecommendationStatus;
  implementationSteps?: string[];
  detectedAt?: Date;
  appliedAt?: Date;
  feedback?: 'positive' | 'negative' | null;
  feedbackText?: string;
  feedbackAt?: Date;
  aiConfidence?: number;
  verifierScore?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

const recommendationSchema = new Schema<IRecommendation>(
  {
    accountId: {
      type: String,
      required: true,
    },
    userId: {
      type: String,
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['rightsizing', 'unused', 'commitment', 'service-switch', 'migration'],
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      required: true,
    },
    resourceId: {
      type: String,
      required: true,
    },
    resourceName: {
      type: String,
      required: true,
    },
    service: {
      type: String,
      required: true,
    },
    provider: {
      type: String,
      enum: ['aws', 'gcp', 'azure'],
      required: true,
    },
    currentCost: {
      type: Number,
      required: true,
    },
    projectedCost: {
      type: Number,
      required: true,
    },
    savings: {
      type: Number,
      required: true,
    },
    savingsPercent: {
      type: Number,
      required: true,
    },
    effort: {
      type: String,
      enum: ['low', 'medium', 'high'],
      required: true,
    },
    risk: {
      type: String,
      enum: ['low', 'medium', 'high'],
      required: true,
    },
    status: {
      type: String,
      enum: ['active', 'dismissed', 'applied'],
      default: 'active',
    },
    implementationSteps: {
      type: [String],
    },
    detectedAt: {
      type: Date,
      default: () => new Date(),
    },
    appliedAt: Date,
    feedback: {
      type: String,
      enum: ['positive', 'negative', null],
      default: null,
    },
    feedbackText: String,
    feedbackAt: Date,
    aiConfidence: Number,
    verifierScore: Number,
  },
  {
    timestamps: true,
  }
);

// Compound indexes for common queries
recommendationSchema.index({ userId: 1, status: 1 });
recommendationSchema.index({ userId: 1, type: 1 });

const Recommendation = mongoose.model<IRecommendation>('Recommendation', recommendationSchema);
export default Recommendation;

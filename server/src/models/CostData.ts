import mongoose, { Schema, Document } from 'mongoose';

export interface ICostData extends Document {
  accountId: string;
  provider: 'aws' | 'gcp' | 'azure';
  date: Date;
  service: string;
  cost: number;
  currency: string;
  usageType?: string;
  region?: string;
  metadata?: Record<string, any>;
  createdAt?: Date;
  updatedAt?: Date;
}

const costDataSchema = new Schema<ICostData>(
  {
    accountId: {
      type: String,
      required: true,
      index: true,
    },
    provider: {
      type: String,
      enum: ['aws', 'gcp', 'azure'],
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    service: {
      type: String,
      required: true,
    },
    cost: {
      type: Number,
      required: true,
    },
    currency: {
      type: String,
      default: 'USD',
    },
    usageType: String,
    region: String,
    metadata: {
      type: Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for date-range queries per account
costDataSchema.index({ accountId: 1, date: 1 });

const CostData = mongoose.model<ICostData>('CostData', costDataSchema);
export default CostData;

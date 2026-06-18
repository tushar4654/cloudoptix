import mongoose, { Schema, Document } from 'mongoose';

export type CloudProvider = 'aws' | 'gcp' | 'azure';
export type AccountStatus = 'pending' | 'connected' | 'error' | 'syncing';

export interface ICloudAccount extends Document {
  userId: string;
  provider: CloudProvider;
  name: string;
  accountId: string;
  encryptedCredentials?: string;
  authType: 'keys' | 'role';
  roleArn?: string;
  externalId?: string;
  status: AccountStatus;
  lastSyncAt?: Date;
  lastSyncError?: string;
  metadata?: {
    region?: string;
    bigQueryDataset?: string;
    tenantId?: string;
    curBucketName?: string;
    curReportPath?: string;
    curRegion?: string;
    isMock?: boolean;
  };
  createdAt?: Date;
  updatedAt?: Date;
}

const cloudAccountSchema = new Schema<ICloudAccount>(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    provider: {
      type: String,
      enum: ['aws', 'gcp', 'azure'],
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    accountId: {
      type: String,
      required: true,
    },
    encryptedCredentials: {
      type: String,
    },
    authType: {
      type: String,
      enum: ['keys', 'role'],
      default: 'keys',
    },
    roleArn: String,
    externalId: String,
    status: {
      type: String,
      enum: ['pending', 'connected', 'error', 'syncing'],
      default: 'pending',
    },
    lastSyncAt: Date,
    lastSyncError: String,
    metadata: {
      type: Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for efficient queries
cloudAccountSchema.index({ userId: 1, provider: 1 });

const CloudAccount = mongoose.model<ICloudAccount>('CloudAccount', cloudAccountSchema);
export default CloudAccount;

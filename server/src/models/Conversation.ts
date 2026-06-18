import mongoose, { Schema, Document } from 'mongoose';

export interface IChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  citations?: string[];
  feedback?: 'positive' | 'negative' | null;
  metadata?: {
    model?: string;
    tokensUsed?: number;
    ragDocsUsed?: number;
  };
}

export interface IConversation extends Document {
  userId: string;
  title: string;
  messages: IChatMessage[];
  context?: {
    page?: string;
    serviceFilter?: string;
    providerFilter?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const chatMessageSchema = new Schema<IChatMessage>(
  {
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    timestamp: {
      type: Date,
      default: () => new Date(),
    },
    citations: [String],
    feedback: {
      type: String,
      enum: ['positive', 'negative', null],
      default: null,
    },
    metadata: {
      model: String,
      tokensUsed: Number,
      ragDocsUsed: Number,
    },
  },
  { _id: false }
);

const conversationSchema = new Schema<IConversation>(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      default: 'New Conversation',
    },
    messages: [chatMessageSchema],
    context: {
      page: String,
      serviceFilter: String,
      providerFilter: String,
    },
  },
  {
    timestamps: true,
  }
);

// Index for listing conversations sorted by recency
conversationSchema.index({ userId: 1, updatedAt: -1 });

const Conversation = mongoose.model<IConversation>('Conversation', conversationSchema);
export default Conversation;

const mongoose = require('mongoose');

const linkSchema = new mongoose.Schema({
  sourceChannelId: { type: String, required: true },
  sourceChannelTitle: { type: String },
  telegramMessageId: { type: Number, required: true },
  originalUrl: { type: String, required: true },
  normalizedUrl: { type: String, required: true, unique: true },
  providerId: { type: String, required: true },
  convertedUrl: { type: String },

  // mediaId stores the file identifier (or a legacy compatibility value).
  // Processing state is stored separately in mediaStatus and related fields.
  mediaId: { type: String, default: 'noMedia' },
  mediaStatus: {
    type: String,
    enum: ['NOT_REQUIRED', 'PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'],
  },
  mediaDownloadAttempts: { type: Number, default: 0 },
  mediaDownloadStartedAt: { type: Date, default: null },
  mediaDownloadCompletedAt: { type: Date, default: null },
  mediaDownloadNextAttemptAt: { type: Date, default: null },
  mediaDownloadError: { type: String, default: null },

  conversionBatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'ConversionBatch' },
  conversionStatus: {
    type: String,
    enum: ['PENDING', 'BATCHED', 'BATCH_SENT', 'COMPLETED', 'FAILED'],
    default: 'PENDING',
  },
  broadcastStatus: {
    type: String,
    enum: ['NOT_CREATED', 'TASKS_CREATED', 'BROADCASTING', 'COMPLETED', 'FAILED'],
    default: 'NOT_CREATED',
  },
  broadcastingTaskCreatedForChannels: { type: [String], default: [] },
  broadcastedOnChannels: { type: [String], default: [] },
  broadcastingFailedOnChannels: { type: [String], default: [] },
}, { timestamps: true });

linkSchema.index({ conversionStatus: 1, createdAt: 1 });
linkSchema.index({ broadcastStatus: 1 });
linkSchema.index({ sourceChannelId: 1 });
linkSchema.index({ mediaStatus: 1, mediaDownloadNextAttemptAt: 1, createdAt: 1 });
linkSchema.index({ sourceChannelId: 1, telegramMessageId: 1, mediaStatus: 1 });

module.exports = mongoose.model('Link', linkSchema);

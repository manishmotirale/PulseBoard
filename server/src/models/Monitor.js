const mongoose = require('mongoose');
const {
  MONITOR_METHODS,
  MONITOR_INTERVALS,
  MONITOR_STATUSES,
  MONITOR_LIMITS,
} = require('../utils/constants');

const monitorSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Monitor name is required'],
      trim: true,
      minlength: [2, 'Monitor name must be at least 2 characters'],
      maxlength: [100, 'Monitor name cannot exceed 100 characters'],
    },
    url: {
      type: String,
      required: [true, 'Target URL is required'],
      trim: true,
      maxlength: [2048, 'Target URL cannot exceed 2048 characters'],
    },
    method: {
      type: String,
      enum: MONITOR_METHODS,
      default: 'GET',
    },
    intervalMinutes: {
      type: Number,
      enum: MONITOR_INTERVALS,
      default: MONITOR_LIMITS.DEFAULT_INTERVAL_MINUTES,
    },
    expectedStatus: {
      type: Number,
      min: 100,
      max: 599,
      default: MONITOR_LIMITS.DEFAULT_EXPECTED_STATUS,
    },
    timeoutMs: {
      type: Number,
      min: MONITOR_LIMITS.MIN_TIMEOUT_MS,
      max: MONITOR_LIMITS.MAX_TIMEOUT_MS,
      default: MONITOR_LIMITS.DEFAULT_TIMEOUT_MS,
    },
    tags: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    status: {
      type: String,
      enum: MONITOR_STATUSES,
      default: 'unknown',
    },
    consecutiveFailures: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
    lastResponseTimeMs: {
      type: Number,
      default: null,
    },
    lastError: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        if (
          ret.owner &&
          typeof ret.owner === 'object' &&
          !(ret.owner instanceof mongoose.Types.ObjectId)
        ) {
          ret.owner = (ret.owner.id || ret.owner._id).toString();
        } else if (ret.owner) {
          ret.owner = ret.owner.toString();
        }
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Compound indexes for tenant listing and background scheduler due-check scans
monitorSchema.index({ owner: 1, createdAt: -1 });
monitorSchema.index({ isActive: 1, lastCheckedAt: 1 });

const Monitor = mongoose.model('Monitor', monitorSchema);

module.exports = Monitor;

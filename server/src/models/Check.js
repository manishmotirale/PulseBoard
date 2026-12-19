const mongoose = require('mongoose');
const { env } = require('../config/env');
const { CHECK_STATUSES } = require('../utils/constants');

const SECONDS_PER_DAY = 24 * 60 * 60;

const checkSchema = new mongoose.Schema(
  {
    monitor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Monitor',
      required: true,
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: CHECK_STATUSES,
      required: true,
    },
    statusCode: {
      type: Number,
      default: null,
    },
    responseTimeMs: {
      type: Number,
      required: true,
      min: 0,
    },
    error: {
      type: String,
      default: null,
    },
    checkedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        if (ret.monitor) ret.monitor = ret.monitor.toString();
        if (ret.owner) ret.owner = ret.owner.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Fast recent-checks lookup and range stats queries per monitor
checkSchema.index({ monitor: 1, checkedAt: -1 });

// Automatic data retention cleanup via MongoDB TTL background monitor
checkSchema.index(
  { checkedAt: 1 },
  {
    expireAfterSeconds: env.retentionDays * SECONDS_PER_DAY,
    name: 'checkedAt_ttl_retention',
  }
);

const Check = mongoose.model('Check', checkSchema);

/**
 * Synchronizes the Check collection's TTL retention index when RETENTION_DAYS changes,
 * avoiding MongoDB IndexOptionsConflict errors on existing deployments.
 *
 * @param {number} [retentionDays=env.retentionDays]
 * @returns {Promise<number>} Active expireAfterSeconds value
 */
async function ensureCheckRetentionIndex(retentionDays = env.retentionDays) {
  const desiredSeconds = retentionDays * SECONDS_PER_DAY;

  try {
    const indexes = await Check.collection.indexes();
    const existing = indexes.find((idx) => idx.name === 'checkedAt_ttl_retention');

    if (existing && existing.expireAfterSeconds !== desiredSeconds) {
      await mongoose.connection.db.command({
        collMod: Check.collection.collectionName,
        index: {
          name: 'checkedAt_ttl_retention',
          expireAfterSeconds: desiredSeconds,
        },
      });
    } else if (!existing) {
      await Check.createIndexes();
    }
  } catch (err) {
    // NamespaceNotFound (code 26) occurs before the collection is created; createIndexes handles it
    if (err?.code === 26 || /ns does not exist/i.test(err?.message || '')) {
      await Check.createIndexes();
    } else {
      throw err;
    }
  }

  return desiredSeconds;
}

Check.ensureCheckRetentionIndex = ensureCheckRetentionIndex;

module.exports = Check;

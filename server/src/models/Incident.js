const mongoose = require('mongoose');
const { INCIDENT_STATUSES } = require('../utils/constants');

const incidentNoteSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: [true, 'Note text is required'],
      trim: true,
      minlength: [1, 'Note text cannot be empty'],
      maxlength: [1000, 'Note text cannot exceed 1000 characters'],
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const incidentSchema = new mongoose.Schema(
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
      enum: INCIDENT_STATUSES,
      default: 'open',
      required: true,
    },
    startedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    triggerReason: {
      type: String,
      required: [true, 'Incident trigger reason is required'],
      trim: true,
      maxlength: [500, 'Trigger reason cannot exceed 500 characters'],
    },
    failedChecks: {
      type: Number,
      default: 1,
      min: 1,
    },
    notes: {
      type: [incidentNoteSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();

        if (
          ret.monitor &&
          typeof ret.monitor === 'object' &&
          !(ret.monitor instanceof mongoose.Types.ObjectId)
        ) {
          ret.monitor = {
            ...ret.monitor,
            id: (ret.monitor.id || ret.monitor._id).toString(),
          };
          delete ret.monitor._id;
          delete ret.monitor.__v;
        } else if (ret.monitor) {
          ret.monitor = ret.monitor.toString();
        }

        if (
          ret.owner &&
          typeof ret.owner === 'object' &&
          !(ret.owner instanceof mongoose.Types.ObjectId)
        ) {
          ret.owner = (ret.owner.id || ret.owner._id).toString();
        } else if (ret.owner) {
          ret.owner = ret.owner.toString();
        }

        if (Array.isArray(ret.notes)) {
          ret.notes = ret.notes.map((note) => {
            const copy = { ...note };
            if (copy._id) {
              copy.id = copy._id.toString();
              delete copy._id;
            }
            return copy;
          });
        }

        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Compound index for tenant incident lists filtered by status and ordered newest-first
incidentSchema.index({ owner: 1, status: 1, startedAt: -1 });

// Partial unique index: guarantees at most ONE active (open or acknowledged) incident per monitor
incidentSchema.index(
  { monitor: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['open', 'acknowledged'] },
    },
    name: 'unique_active_incident_per_monitor',
  }
);

const Incident = mongoose.model('Incident', incidentSchema);

module.exports = Incident;

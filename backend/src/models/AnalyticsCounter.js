import mongoose from 'mongoose';

export const PUBLIC_PAGE_VIEW_COUNTER_KEY = 'public-page-views';

const analyticsCounterSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    enum: [PUBLIC_PAGE_VIEW_COUNTER_KEY],
  },
  total: {
    type: Number,
    required: true,
    default: 0,
    min: 0,
    validate: { validator: Number.isSafeInteger, message: 'Counter total must be a non-negative integer.' },
  },
});

analyticsCounterSchema.index({ key: 1 }, { unique: true, name: 'analytics_counter_key_unique' });

const AnalyticsCounter = mongoose.models.AnalyticsCounter
  || mongoose.model('AnalyticsCounter', analyticsCounterSchema);

export default AnalyticsCounter;

import mongoose from 'mongoose';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Each session stores only its opaque session id, SHA-256 refresh-token hash,
// expiry and creation time. Raw refresh tokens are never persisted.
const refreshSessionSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, minlength: 36, maxlength: 36 },
    tokenHash: { type: String, required: true, match: /^[a-f\d]{64}$/i },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: emailPattern,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['admin'],
      default: 'admin',
      unique: true,
    },
    // Hidden by default; needed only by refresh and logout flows.
    refreshSessions: {
      type: [refreshSessionSchema],
      default: [],
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_document, value) {
        delete value.passwordHash;
        delete value.refreshSessions;
        return value;
      },
    },
    toObject: {
      transform(_document, value) {
        delete value.passwordHash;
        delete value.refreshSessions;
        return value;
      },
    },
  }
);

const User = mongoose.models.User || mongoose.model('User', userSchema);

export default User;

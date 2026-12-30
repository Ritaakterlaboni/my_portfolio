import bcrypt from 'bcrypt';
import User from '../models/User.js';

const BCRYPT_ROUNDS = 12;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AdminAlreadyExistsError extends Error {
  constructor() {
    super('An administrator account already exists. No account was changed.');
    this.name = 'AdminAlreadyExistsError';
    this.code = 'ADMIN_ALREADY_EXISTS';
  }
}

export function validateAdminInput({ name, email, password }) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
    throw new Error('ADMIN_NAME must be a non-empty name of at most 100 characters.');
  }
  if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim()) || email.trim().length > 254) {
    throw new Error('ADMIN_EMAIL must be a valid email address.');
  }
  if (
    typeof password !== 'string' ||
    Buffer.byteLength(password, 'utf8') < 12 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new Error('ADMIN_PASSWORD must contain 12 to 72 UTF-8 bytes.');
  }
}

export async function provisionAdmin({ name, email, password }) {
  validateAdminInput({ name, email, password });
  if (await User.exists({ role: 'admin' })) {
    throw new AdminAlreadyExistsError();
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  try {
    const user = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role: 'admin',
    });
    return {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
    };
  } catch (error) {
    if (error?.code === 11000 && (error?.keyPattern?.role || error?.keyValue?.role)) {
      throw new AdminAlreadyExistsError();
    }
    throw error;
  }
}

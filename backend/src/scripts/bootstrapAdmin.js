import dotenv from 'dotenv';
import { configureLocalDnsWorkaround } from '../config/dns.js';

dotenv.config();
configureLocalDnsWorkaround();

const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error('Admin bootstrap failed: set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD in the environment.');
  process.exitCode = 1;
} else {
  const { connectDB, disconnectDB } = await import('../config/db.js');
  try {
    await connectDB();
    const User = (await import('../models/User.js')).default;
    await User.init();
    const { provisionAdmin } = await import('../services/adminBootstrap.js');
    await provisionAdmin({ name: ADMIN_NAME, email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    console.info('Administrator account provisioned.');
  } catch (error) {
    if (error?.code === 'ADMIN_ALREADY_EXISTS') {
      console.error('Admin bootstrap refused: an administrator already exists; no account was changed.');
    } else {
      const errorName = /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error?.name ?? '') ? error.name : 'Error';
      console.error(`Admin bootstrap failed (${errorName}).`);
    }
    process.exitCode = 1;
  } finally {
    try {
      await disconnectDB();
    } catch {
      console.error('Admin bootstrap could not close its database connection cleanly.');
      process.exitCode = 1;
    }
  }
}

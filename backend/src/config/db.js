import mongoose from 'mongoose';

const SERVER_SELECTION_TIMEOUT_MS = 10_000;
let connectionPromise;

export async function connectDB({ dbName } = {}) {
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri) {
    console.error('MongoDB connection failed: MONGODB_URI is not configured.');
    throw new Error('MONGODB_URI is required to start the backend.');
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  if (mongoose.connection.readyState === 2) {
    return mongoose.connection.asPromise();
  }

  connectionPromise = mongoose
    .connect(uri, {
      serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
      ...(dbName ? { dbName } : {}),
    })
    .then(({ connection }) => {
      console.info('MongoDB connection established.');
      return connection;
    })
    .catch((error) => {
      const errorType = error instanceof Error ? error.name : 'Error';
      console.error(
        `MongoDB connection failed (${errorType}). Verify MONGODB_URI, Atlas network access, and database credentials.`
      );
      throw new Error('MongoDB connection could not be established.');
    })
    .finally(() => {
      connectionPromise = undefined;
    });

  return connectionPromise;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

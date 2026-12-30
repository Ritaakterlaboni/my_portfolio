
import dotenv from 'dotenv';

dotenv.config();

const { configureLocalDnsWorkaround } = await import('./config/dns.js');
configureLocalDnsWorkaround();

const portValue = process.env.PORT?.trim();
const configuredPort = portValue ? Number(portValue) : 5000;

const isValidPort =
  (!portValue || /^\d+$/.test(portValue)) &&
  Number.isSafeInteger(configuredPort) &&
  configuredPort >= 1 &&
  configuredPort <= 65535;

if (!isValidPort) {
  console.error('Backend startup failed: PORT must be an integer between 1 and 65535.');
  process.exitCode = 1;
} else {
  let server;
  let disconnectDB = async () => {};
  let isShuttingDown = false;

  const shutdown = async (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    console.info(`${signal} received. Shutting down backend.`);

    try {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) =>
            error ? reject(error) : resolve()
          );
        });
      }
    } finally {
      await disconnectDB();
    }
  };

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      shutdown(signal).catch(() => {
        console.error('Backend shutdown failed.');
        process.exitCode = 1;
      });
    });
  }

  try {
    const { validateAuthConfig } = await import('./config/auth.js');
    validateAuthConfig();

    const {
      connectDB,
      disconnectDB: closeDB
    } = await import('./config/db.js');

    disconnectDB = closeDB;

    const { default: app } = await import('./app.js');

    await connectDB();

    const [
      userModule,
      messageModule,
      projectModule,
      projectAssetModule,
      blogPostModule,
      blogAssetModule,
      skillModule,
      analyticsCounterModule
    ] = await Promise.all([
      import('./models/User.js'),
      import('./models/Message.js'),
      import('./models/Project.js'),
      import('./models/ProjectAsset.js'),
      import('./models/BlogPost.js'),
      import('./models/BlogAsset.js'),
      import('./models/Skill.js'),
      import('./models/AnalyticsCounter.js')
    ]);

    await Promise.all([
      userModule.default.init(),
      messageModule.default.init(),
      projectModule.default.init(),
      projectAssetModule.default.init(),
      blogPostModule.default.init(),
      blogAssetModule.default.init(),
      skillModule.default.init(),
      analyticsCounterModule.default.init()
    ]);

    console.info('MongoDB models and indexes initialized.');

    // Updated for Render deployment
    server = app.listen(configuredPort, '0.0.0.0');

    server.once('listening', () => {
      console.info(`Backend listening on port ${configuredPort}`);
    });

    server.on('error', (error) => {
      const errorCode =
        /^[A-Z0-9_]{1,64}$/.test(error?.code ?? '')
          ? error.code
          : 'SERVER_ERROR';

      console.error(`Backend startup failed (${errorCode}).`);

      disconnectDB().catch(() => {
        console.error('MongoDB disconnect failed after server startup error.');
      });

      process.exitCode = 1;
    });

  } catch (error) {
    try {
      await disconnectDB();
    } catch {
      console.error('MongoDB disconnect failed after startup error.');
    }

    const errorName =
      /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error?.name ?? '')
        ? error.name
        : 'Error';

    console.error(`Backend startup failed (${errorName}).`);

    process.exitCode = 1;
  }
}

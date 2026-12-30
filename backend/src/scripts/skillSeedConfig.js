const DATABASE_NAME_PATTERN = /^[a-z\d_-]{1,63}$/i;
const PORTFOLIO_DATABASE_PATTERN = /portfolio/i;
const UNSAFE_DATABASE_MARKER = /prod(?:uction)?|stag(?:e|ing)|test(?:ing)?|integration/i;

export function parseSkillSeedArguments(args) {
  if (args.length === 1 && args[0] === '--plan-only') return { mode: 'plan-only' };

  const modeFlags = args.filter((arg) => ['--dry-run', '--apply'].includes(arg));
  const targetIndexes = args.reduce((indexes, arg, index) => (
    arg === '--target-database' ? [...indexes, index] : indexes
  ), []);
  const targetIndex = targetIndexes[0];
  const targetDatabase = targetIndex === undefined ? '' : args[targetIndex + 1] ?? '';
  const confirmationCount = args.filter((arg) => arg === '--confirm-seed-skills').length;
  const mode = modeFlags[0] === '--dry-run' ? 'dry-run' : modeFlags[0] === '--apply' ? 'apply' : '';

  if (
    modeFlags.length !== 1 ||
    !mode ||
    targetIndexes.length !== 1 ||
    !targetDatabase ||
    targetDatabase.startsWith('--') ||
    args.length !== 3 + confirmationCount ||
    confirmationCount > 1 ||
    args.some((arg) => arg.startsWith('--') && ![
      '--dry-run', '--apply', '--target-database', '--confirm-seed-skills',
    ].includes(arg))
  ) {
    throw new Error('Specify --plan-only, or one database mode with --target-database.');
  }

  if (mode === 'dry-run' && confirmationCount !== 0) {
    throw new Error('Dry-run mode does not accept the write confirmation flag.');
  }
  if (mode === 'apply' && confirmationCount !== 1) {
    throw new Error('Apply mode requires --confirm-seed-skills.');
  }

  return { mode, targetDatabase };
}

export function getConfiguredDatabaseName(uri) {
  if (typeof uri !== 'string' || !uri.trim() || /[%](?![a-f\d]{2})/i.test(uri) || /[\s\\#]/.test(uri)) {
    return '';
  }
  const scheme = uri.match(/^mongodb(?:\+srv)?:\/\//i)?.[0];
  if (!scheme) return '';
  const remainder = uri.slice(scheme.length);
  const slashIndex = remainder.indexOf('/');
  if (slashIndex <= 0) return '';
  const pathAndQuery = remainder.slice(slashIndex + 1);
  const queryIndex = pathAndQuery.indexOf('?');
  const encodedName = queryIndex < 0 ? pathAndQuery : pathAndQuery.slice(0, queryIndex);
  if (!encodedName || encodedName.includes('/') || (queryIndex >= 0 && !pathAndQuery.slice(queryIndex + 1))) return '';
  try {
    const name = decodeURIComponent(encodedName);
    return DATABASE_NAME_PATTERN.test(name) ? name : '';
  } catch {
    return '';
  }
}

export function assertSafeSkillSeedTarget({ uri, targetDatabase, nodeEnv }) {
  if (nodeEnv !== 'development') {
    throw new Error('Skills migration requires NODE_ENV=development.');
  }
  if (typeof targetDatabase !== 'string' || !DATABASE_NAME_PATTERN.test(targetDatabase)) {
    throw new Error('An explicit valid target database name is required.');
  }
  const actualDatabase = getConfiguredDatabaseName(uri);
  if (!actualDatabase || actualDatabase !== targetDatabase) {
    throw new Error('Configured database does not exactly match the explicit target name.');
  }
  if (!PORTFOLIO_DATABASE_PATTERN.test(actualDatabase) || UNSAFE_DATABASE_MARKER.test(actualDatabase)) {
    throw new Error('Configured database is not an allowed development portfolio database.');
  }
  return actualDatabase;
}

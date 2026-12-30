const SUPPORTED_NODE_ENVS = new Set(['development', 'test', 'production']);

export function getNodeEnv(env = process.env) {
  const value = env.NODE_ENV;
  if (!SUPPORTED_NODE_ENVS.has(value)) {
    throw new Error('NODE_ENV must be development, test, or production.');
  }
  return value;
}

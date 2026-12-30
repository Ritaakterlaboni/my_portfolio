import { setServers } from 'node:dns/promises';

export function configureLocalDnsWorkaround() {
  if (process.platform === 'win32' && process.env.NODE_ENV === 'development') {
    setServers(['1.1.1.1', '8.8.8.8']);
  }
}

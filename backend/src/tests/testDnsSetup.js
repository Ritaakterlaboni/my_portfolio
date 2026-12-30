import { setServers } from 'node:dns/promises';

export const INTEGRATION_TEST_DNS_SERVERS = Object.freeze(['8.8.8.8', '8.8.4.4']);
let configuredInThisProcess = false;

// This module is imported by every database integration test file. Node's
// test runner starts each file in its own process, so each process configures
// DNS before its first Mongoose connection attempt.
export function configureIntegrationTestDns(setter = setServers) {
  setter([...INTEGRATION_TEST_DNS_SERVERS]);
  configuredInThisProcess = true;
}

configureIntegrationTestDns();

export function assertIntegrationTestDnsConfigured() {
  if (!configuredInThisProcess) {
    throw new Error('Integration-test DNS resolver configuration is not active.');
  }
  return true;
}

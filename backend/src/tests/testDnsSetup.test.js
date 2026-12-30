import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertIntegrationTestDnsConfigured,
  configureIntegrationTestDns,
  INTEGRATION_TEST_DNS_SERVERS,
} from './testDnsSetup.js';

test('integration test resolver is configured before database setup', () => {
  assert.equal(assertIntegrationTestDnsConfigured(), true);
  let configuredServers;
  configureIntegrationTestDns((servers) => { configuredServers = servers; });
  assert.deepEqual(configuredServers, ['8.8.8.8', '8.8.4.4']);
  assert.deepEqual(INTEGRATION_TEST_DNS_SERVERS, ['8.8.8.8', '8.8.4.4']);
});

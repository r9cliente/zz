import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampInstaboxAutoStopSeconds,
  isMachineAlreadyStoppedForMode,
  maskInstaboxApiKey,
  normalizeInstaboxShutdownMode,
  normalizeInstaboxState,
  parseInstaboxMachineList,
  parseInstaboxOperation,
  resolveStartActionForState,
  resolveStopActionForMode,
  validateInstaboxBaseUrl,
  validateInstaboxIdentifier,
} from './instabox';

test('validateInstaboxBaseUrl accepts default and subdomains of instabox.sh over HTTPS', () => {
  assert.deepEqual(validateInstaboxBaseUrl(undefined), {
    valid: true,
    url: 'https://api.instabox.sh',
  });
  assert.deepEqual(validateInstaboxBaseUrl('https://api.instabox.sh/'), {
    valid: true,
    url: 'https://api.instabox.sh',
  });
  assert.deepEqual(validateInstaboxBaseUrl('https://eu.api.instabox.sh'), {
    valid: true,
    url: 'https://eu.api.instabox.sh',
  });
});

test('validateInstaboxBaseUrl blocks HTTP, non-instabox domains, localhost, and IP literals (SSRF guard)', () => {
  assert.equal(validateInstaboxBaseUrl('http://api.instabox.sh').valid, false);
  assert.equal(validateInstaboxBaseUrl('https://evil.com/v1').valid, false);
  assert.equal(validateInstaboxBaseUrl('https://api.instabox.sh.evil.com').valid, false);
  assert.equal(validateInstaboxBaseUrl('https://127.0.0.1:8080').valid, false);
  assert.equal(validateInstaboxBaseUrl('https://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateInstaboxBaseUrl('https://localhost:3000').valid, false);
  assert.equal(validateInstaboxBaseUrl('https://user:pass@api.instabox.sh').valid, false);
});

test('validateInstaboxIdentifier allows safe machine names/IDs and blocks traversal/shell chars', () => {
  assert.equal(validateInstaboxIdentifier('cheff'), 'cheff');
  assert.equal(validateInstaboxIdentifier('mch_01abc-DEF.2'), 'mch_01abc-DEF.2');
  assert.equal(validateInstaboxIdentifier('../etc/passwd'), null);
  assert.equal(validateInstaboxIdentifier('cheff; rm -rf /'), null);
  assert.equal(validateInstaboxIdentifier(''), null);
});

test('state normalization and start/stop action resolution handle paused, stopped, and running states', () => {
  assert.equal(normalizeInstaboxState('RUNNING'), 'running');
  assert.equal(normalizeInstaboxState('suspended'), 'suspended');
  assert.equal(normalizeInstaboxState('halted'), 'stopped');

  assert.equal(resolveStartActionForState('running'), 'none');
  assert.equal(resolveStartActionForState('paused'), 'resume');
  assert.equal(resolveStartActionForState('suspended'), 'resume');
  assert.equal(resolveStartActionForState('stopped'), 'start');

  assert.equal(resolveStopActionForMode('stop'), 'stop');
  assert.equal(resolveStopActionForMode('suspend'), 'suspend');
  assert.equal(normalizeInstaboxShutdownMode('suspend'), 'suspend');
  assert.equal(normalizeInstaboxShutdownMode('other'), 'stop');

  assert.equal(isMachineAlreadyStoppedForMode('stopped', 'stop'), true);
  assert.equal(isMachineAlreadyStoppedForMode('paused', 'stop'), false);
  assert.equal(isMachineAlreadyStoppedForMode('paused', 'suspend'), true);
});

test('clampInstaboxAutoStopSeconds and maskInstaboxApiKey behave safely', () => {
  assert.equal(clampInstaboxAutoStopSeconds(0), 0);
  assert.equal(clampInstaboxAutoStopSeconds(-10), 0);
  assert.equal(clampInstaboxAutoStopSeconds(99999), 3600);
  assert.equal(maskInstaboxApiKey(''), '');
  assert.equal(maskInstaboxApiKey('shortkey'), '••••••••');
  assert.equal(maskInstaboxApiKey('demo_1234567890_abcd'), 'demo••••abcd');
});

test('parseInstaboxMachineList and parseInstaboxOperation parse standard API shapes', () => {
  const machines = parseInstaboxMachineList({
    machines: [
      { id: 'mch_1', name: 'cheff', state: 'stopped', desired_state: 'stopped', size: 'medium' },
      { id: 'mch_2', name: 'worker', status: 'running' },
    ],
  });
  assert.equal(machines.length, 2);
  assert.equal(machines[0].name, 'cheff');
  assert.equal(machines[0].state, 'stopped');
  assert.equal(machines[1].state, 'running');

  const op = parseInstaboxOperation({
    operation: { id: 'op_99', status: 'succeeded', type: 'machine.stop' },
  });
  assert.deepEqual(op, { id: 'op_99', status: 'succeeded', type: 'machine.stop', error: undefined });
});

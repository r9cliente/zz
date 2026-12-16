import test from 'node:test';
import assert from 'node:assert/strict';
import { InstaboxLicenseManager, type InstaboxRuntimeEnv } from './instaboxLicenseService';

function createMockEnv(overrides: Partial<InstaboxRuntimeEnv> = {}): InstaboxRuntimeEnv {
  return {
    apiKey: 'demo_test_instabox_key_0000',
    licenseEnabled: true,
    machineName: 'cheff',
    machineId: '',
    shutdownMode: 'stop',
    autoStopSeconds: 0,
    apiBaseUrl: 'https://api.instabox.sh',
    ...overrides,
  };
}

function createFakeInstaboxServer(initialState: 'stopped' | 'paused' | 'running' = 'stopped') {
  let state = initialState;
  const calls: Array<{ method: string; path: string; idempotencyKey: string | null }> = [];

  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({
      method,
      path: url.pathname,
      idempotencyKey: headers['Idempotency-Key'] ?? null,
    });

    if (method === 'GET' && url.pathname === '/v1/machines') {
      return new Response(
        JSON.stringify({
          machines: [{ id: 'mch_cheff_01', name: 'cheff', state }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (method === 'GET' && url.pathname === '/v1/machines/mch_cheff_01') {
      return new Response(
        JSON.stringify({ id: 'mch_cheff_01', name: 'cheff', state }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (method === 'POST' && url.pathname === '/v1/machines/mch_cheff_01/start') {
      state = 'running';
      return new Response(
        JSON.stringify({ operation: { id: 'op_start_1', status: 'running' } }),
        { status: 202, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (method === 'POST' && url.pathname === '/v1/machines/mch_cheff_01/resume') {
      state = 'running';
      return new Response(
        JSON.stringify({ operation: { id: 'op_resume_1', status: 'succeeded' } }),
        { status: 202, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (method === 'POST' && url.pathname === '/v1/machines/mch_cheff_01/stop') {
      state = 'stopped';
      return new Response(
        JSON.stringify({ operation: { id: 'op_stop_1', status: 'succeeded' } }),
        { status: 202, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (method === 'POST' && url.pathname === '/v1/machines/mch_cheff_01/suspend') {
      state = 'paused';
      return new Response(
        JSON.stringify({ operation: { id: 'op_suspend_1', status: 'succeeded' } }),
        { status: 202, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (method === 'GET' && url.pathname.startsWith('/v1/operations/')) {
      return new Response(
        JSON.stringify({ id: url.pathname.split('/').pop(), status: 'succeeded' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
  };

  return { fetchImpl, calls, getState: () => state };
}

test('runLicenseValidationCycle starts stopped machine, validates, and stops immediately to save usage', async () => {
  const fake = createFakeInstaboxServer('stopped');
  const manager = new InstaboxLicenseManager({
    envReader: () => createMockEnv(),
    fetchImpl: fake.fetchImpl,
    sleepImpl: async () => {},
  });

  const { result, receipt } = await manager.runLicenseValidationCycle(async ({ machine }) => {
    assert.equal(machine?.name, 'cheff');
    assert.equal(machine?.state, 'running');
    assert.equal(fake.getState(), 'running');
    return { allowed: true };
  });

  assert.deepEqual(result, { allowed: true });
  assert.equal(receipt.started, true);
  assert.equal(receipt.startAction, 'start');
  assert.equal(receipt.stopped, true);
  assert.equal(receipt.stopAction, 'stop');
  assert.equal(receipt.autoStopped, true);
  assert.equal(receipt.finalState, 'stopped');
  assert.equal(fake.getState(), 'stopped');

  const postCalls = fake.calls.filter((c) => c.method === 'POST');
  assert.equal(postCalls.length, 2);
  assert.ok(postCalls[0].idempotencyKey, 'start POST must send Idempotency-Key');
  assert.ok(postCalls[1].idempotencyKey, 'stop POST must send Idempotency-Key');
});

test('runLicenseValidationCycle guarantees machine shutdown even when validation throws', async () => {
  const fake = createFakeInstaboxServer('stopped');
  const manager = new InstaboxLicenseManager({
    envReader: () => createMockEnv(),
    fetchImpl: fake.fetchImpl,
    sleepImpl: async () => {},
  });

  await assert.rejects(
    async () => {
      await manager.runLicenseValidationCycle(async () => {
        assert.equal(fake.getState(), 'running');
        throw new Error('simulated validation failure');
      });
    },
    /simulated validation failure/,
  );

  assert.equal(fake.getState(), 'stopped', 'Machine must be stopped even after callback error');
});

test('paused machine uses /resume instead of /start and respects suspend shutdown mode', async () => {
  const fake = createFakeInstaboxServer('paused');
  const manager = new InstaboxLicenseManager({
    envReader: () => createMockEnv({ shutdownMode: 'suspend' }),
    fetchImpl: fake.fetchImpl,
    sleepImpl: async () => {},
  });

  const { receipt } = await manager.runLicenseValidationCycle(async () => 'ok');
  assert.equal(receipt.startAction, 'resume');
  assert.equal(receipt.stopAction, 'suspend');
  assert.equal(fake.getState(), 'paused');
});

test('concurrent validations share one start window and stop only after the last finishes', async () => {
  const fake = createFakeInstaboxServer('stopped');
  const manager = new InstaboxLicenseManager({
    envReader: () => createMockEnv(),
    fetchImpl: fake.fetchImpl,
    sleepImpl: async () => {},
  });

  let releaseFirst!: () => void;
  const firstGate = new Promise<void>((r) => {
    releaseFirst = r;
  });

  const p1 = manager.runLicenseValidationCycle(async () => {
    await firstGate;
    return 'v1';
  });

  const p2 = manager.runLicenseValidationCycle(async () => {
    assert.equal(fake.getState(), 'running');
    return 'v2';
  });

  const res2 = await p2;
  assert.equal(res2.result, 'v2');
  assert.equal(res2.receipt.stopAction, 'deferred');
  assert.equal(fake.getState(), 'running', 'Must stay running while first lease is still active');

  releaseFirst();
  const res1 = await p1;
  assert.equal(res1.result, 'v1');
  assert.equal(res1.receipt.stopped, true);
  assert.equal(fake.getState(), 'stopped');
});

test('missing INSTABOX_API_KEY skips remote calls safely without crashing validation', async () => {
  const fake = createFakeInstaboxServer('stopped');
  const manager = new InstaboxLicenseManager({
    envReader: () => createMockEnv({ apiKey: '' }),
    fetchImpl: fake.fetchImpl,
    sleepImpl: async () => {},
  });

  const { result, receipt } = await manager.runLicenseValidationCycle(async () => ({ ok: true }));
  assert.deepEqual(result, { ok: true });
  assert.equal(receipt.configured, false);
  assert.equal(fake.calls.length, 0);
});

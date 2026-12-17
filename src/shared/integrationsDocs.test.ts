import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIntegrationCodeSnippet,
  filterIntegrationDocs,
  formatJsonPretty,
  getIntegrationDocEntries,
  parseAndValidateJsonPayload,
} from './integrationsDocs';

test('getIntegrationDocEntries includes all 5 MCP tools and core integration endpoints', () => {
  const entries = getIntegrationDocEntries({
    sampleLeadId: 'lead-custom-42',
    sampleLeadName: 'Carlos Lima',
    companyName: 'Loja Alpha',
  });

  const mcpTools = entries
    .filter((e) => e.category === 'mcp')
    .map((e) => e.mcpToolName);

  assert.deepEqual(mcpTools, [
    'list_conversations',
    'read_messages',
    'send_reply',
    'toggle_ai_pause',
    'update_agent_prompt',
  ]);

  const readEntry = entries.find((e) => e.id === 'mcp-read-messages');
  assert.ok(readEntry);
  assert.equal((readEntry.requestPayload.args as { leadId: string }).leadId, 'lead-custom-42');

  assert.ok(entries.some((e) => e.path === '/api/integrations/external-stock/lookup'));
  assert.ok(entries.some((e) => e.path === '/api/integrations/external-stock/backorders'));
  assert.ok(entries.some((e) => e.method === 'WEBHOOK'));
  assert.ok(entries.some((e) => e.path === '/api/platform/calendar/events'));
  assert.ok(entries.some((e) => e.path === '/api/platform/config'));
});

test('filterIntegrationDocs filters by category and accent-insensitive query', () => {
  const entries = getIntegrationDocEntries();

  const mcpOnly = filterIntegrationDocs(entries, 'mcp', '');
  assert.equal(mcpOnly.length, 5);
  assert.ok(mcpOnly.every((e) => e.category === 'mcp'));

  const byAccentSearch = filterIntegrationDocs(entries, 'all', 'cotacao');
  assert.ok(byAccentSearch.length >= 2);
  assert.ok(byAccentSearch.some((e) => e.id === 'stock-supplier-webhook'));

  const byFieldSearch = filterIntegrationDocs(entries, 'mcp', 'systemPrompt');
  assert.equal(byFieldSearch.length, 1);
  assert.equal(byFieldSearch[0].id, 'mcp-update-agent-prompt');
});

test('parseAndValidateJsonPayload validates JSON objects and rejects malformed or non-object inputs', () => {
  const valid = parseAndValidateJsonPayload('{"tool":"list_conversations","args":{}}');
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.parsed.tool, 'list_conversations');
    assert.ok(valid.formatted.includes('\n'));
  }

  const emptyRes = parseAndValidateJsonPayload('   ');
  assert.equal(emptyRes.valid, false);

  const arrayRes = parseAndValidateJsonPayload('[1, 2, 3]');
  assert.equal(arrayRes.valid, false);

  const brokenRes = parseAndValidateJsonPayload('{"tool": }');
  assert.equal(brokenRes.valid, false);
});

test('buildIntegrationCodeSnippet produces live curl, javascript, and python snippets', () => {
  const entries = getIntegrationDocEntries();
  const entry = entries.find((e) => e.id === 'mcp-send-reply')!;
  const customPayload = formatJsonPretty({
    tool: 'send_reply',
    args: { leadId: 'lead-99', text: 'Oi!' },
  });

  const curl = buildIntegrationCodeSnippet(entry, 'curl', {
    origin: 'https://demo.zapsaaspro.com.br/',
    payloadJson: customPayload,
    token: 'mcp_live_secret_123',
  });
  assert.ok(curl.includes('curl -X POST "https://demo.zapsaaspro.com.br/api/mcp/rpc"'));
  assert.ok(curl.includes('Authorization: Bearer mcp_live_secret_123'));
  assert.ok(curl.includes('"leadId": "lead-99"'));

  const js = buildIntegrationCodeSnippet(entry, 'javascript', {
    origin: 'https://demo.zapsaaspro.com.br',
    payloadJson: customPayload,
    token: 'mcp_live_secret_123',
  });
  assert.ok(js.includes("fetch('https://demo.zapsaaspro.com.br/api/mcp/rpc'"));
  assert.ok(js.includes('Bearer mcp_live_secret_123'));

  const py = buildIntegrationCodeSnippet(entry, 'python', {
    origin: 'https://demo.zapsaaspro.com.br',
    payloadJson: customPayload,
    token: 'mcp_live_secret_123',
  });
  assert.ok(py.includes('requests.request("POST"'));
  assert.ok(py.includes('"leadId": "lead-99"'));

  // Outbound webhook renders server receiver templates for JS & Python
  const webhookEntry = entries.find((e) => e.id === 'stock-supplier-webhook')!;
  const webhookJs = buildIntegrationCodeSnippet(webhookEntry, 'javascript', {
    origin: 'https://demo.zapsaaspro.com.br',
    payloadJson: formatJsonPretty(webhookEntry.requestPayload),
  });
  assert.ok(webhookJs.includes("app.post('/webhooks/cotacoes'"));

  const webhookPy = buildIntegrationCodeSnippet(webhookEntry, 'python', {
    origin: 'https://demo.zapsaaspro.com.br',
    payloadJson: formatJsonPretty(webhookEntry.requestPayload),
  });
  assert.ok(webhookPy.includes('@app.post("/webhooks/cotacoes")'));
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  buildRequest,
  responseText,
  classifyFailure,
  logFailure,
  requestJson,
  parseAssistantPayload,
} = require('../ai-provider.js');

test('Anthropic request uses only its required authorization header', () => {
  const request = buildRequest('anthropic', 'temporary-anthropic-key', 'system', 'question');
  const body = JSON.parse(request.options.body);
  assert.equal(request.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(request.options.headers['x-api-key'], 'temporary-anthropic-key');
  assert.equal(request.options.headers.Authorization, undefined);
  assert.equal(request.options.headers['anthropic-version'], '2026-10-21');
  assert.equal(body.model, 'claude-sonnet-5-5');
  assert.deepEqual(body.thinking, { type: 'adaptive' });
});

test('OpenAI request uses the Responses API and bearer authorization', () => {
  const request = buildRequest('openai', 'temporary-openai-key', 'system', 'question');
  const body = JSON.parse(request.options.body);
  assert.equal(request.url, 'https://api.openai.com/v1/responses');
  assert.equal(request.options.headers.Authorization, 'Bearer temporary-openai-key');
  assert.equal(body.model, 'gpt-6-luna');
  assert.equal(body.instructions, 'system');
  assert.equal(body.input, 'question');
  assert.equal(body.store, false);
  assert.equal(body.text.format.type, 'json_schema');
  assert.equal(body.text.format.strict, true);
});

test('assistant payload parser accepts JSON and fenced JSON', () => {
  const sent = { answer: '정상 답변', keyPoints: ['핵심'], obsidian: '# 메모' };
  const expected = { ...sent, truncated: false };
  assert.deepEqual(parseAssistantPayload(JSON.stringify(sent)), expected);
  assert.deepEqual(parseAssistantPayload(`\`\`\`json\n${JSON.stringify(sent)}\n\`\`\``), expected);
});

test('truncated JSON displays the partial answer without exposing the JSON wrapper', () => {
  const parsed = parseAssistantPayload('{"answer":"첫째 줄\\n둘째 줄의 일부');
  assert.equal(parsed.answer, '첫째 줄\n둘째 줄의 일부');
  assert.doesNotMatch(parsed.answer, /\{"answer"/);
  assert.deepEqual(parsed.keyPoints, []);
  // 2026-09-26 독립 리뷰 발견: 이 복구 경로는 완전한 성공 응답과 똑같은 모양을
  // 반환해서, 호출자가 잘림 여부를 구분할 방법이 전혀 없었다.
  assert.equal(parsed.truncated, true, 'recovery path must flag the response as possibly incomplete');
});

test('a fully-parsed JSON response is never flagged as truncated', () => {
  const parsed = parseAssistantPayload(JSON.stringify({ answer: '완전한 답변', keyPoints: [], obsidian: '' }));
  assert.equal(parsed.truncated, false);
});

test('provider response text is normalized', () => {
  assert.equal(responseText('anthropic', {
    content: [
      { type: 'thinking', thinking: '', signature: 'opaque-signature' },
      { type: 'text', text: 'Claude answer' },
      { type: 'text', text: 'Second paragraph' },
    ],
  }), 'Claude answer\nSecond paragraph');
  assert.equal(responseText('openai', {
    output: [{ content: [{ type: 'output_text', text: 'OpenAI answer' }] }],
  }), 'OpenAI answer');
});

test('provider request parses JSON and forwards an abort signal', async () => {
  let signal;
  const request = { url: 'https://example.com', options: { method: 'POST' } };
  const data = await requestJson(request, {
    fetchImpl: async (_url, options) => {
      signal = options.signal;
      return { ok: true, status: 200, headers: { get: () => null }, text: async () => '{"ok":true}' };
    },
  });
  assert.deepEqual(data, { ok: true });
  assert.equal(signal.aborted, false);
});

test('provider timeout aborts the underlying request and keeps the intended diagnostic', async () => {
  let signal;
  const request = { url: 'https://example.com', options: {} };
  await assert.rejects(
    requestJson(request, {
      timeoutMs: 5,
      fetchImpl: (_url, options) => {
        signal = options.signal;
        return new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            const error = new Error('aborted');
            error.name = 'AbortError';
            reject(error);
          }, { once: true });
        });
      },
    }),
    error => error.kind === 'timeout' && /시간 초과/.test(error.message),
  );
  assert.equal(signal.aborted, true);
});

test('provider HTTP failures keep status, request ID, and operator classification', async () => {
  const request = { url: 'https://example.com', options: {} };
  let failure;
  await assert.rejects(
    requestJson(request, {
      fetchImpl: async () => ({
        ok: false,
        status: 429,
        headers: { get: name => (name === 'request-id' ? 'req-test' : null) },
        text: async () => '{"error":{"message":"rate limited"}}',
      }),
    }),
    error => {
      failure = error;
      return error.message === 'rate limited';
    },
  );
  assert.equal(classifyFailure(failure), 'rate_limit');
  assert.equal(failure.status, 429);
  assert.equal(failure.requestId, 'req-test');
  const entries = [];
  logFailure('test.provider', failure, { error: (...args) => entries.push(args) });
  assert.match(entries[0][0], /^\[\d{4}-\d{2}-\d{2}T.*Z\] test\.provider rate_limit request_id=req-test$/);
  assert.equal(entries[0][1], failure);
});

test('invalid success JSON is a response failure with the parse error as its cause', async () => {
  const request = { url: 'https://example.com', options: {} };
  await assert.rejects(
    requestJson(request, {
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        text: async () => '<html>not json</html>',
      }),
    }),
    error => classifyFailure(error) === 'response' && error.cause instanceof SyntaxError,
  );
});

test('API keys stay out of persistent browser storage and are cleared on pagehide', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.match(html, /addEventListener\('pagehide', clearEphemeralKeys\)/);
  assert.match(html, /id="openai-key"[^>]*autocomplete="off"/);
  assert.doesNotMatch(html, /LS\.set\([^\n]*(claude-key|openai-key)|localStorage\.setItem\([^\n]*(claude|openai).*key/i);
});

test('the selected provider key is cleared after both successful and failed requests', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const ask = html.match(/async function askAI\(\) \{[\s\S]*?\n\}/)?.[0] || '';
  assert.match(ask, /finally\s*\{[\s\S]*clearProviderKey\(provider\)/);
});

test('AI note generation reuses the provider adapter and clears its key', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const note = html.split('async function aiNote() {')[1]?.split('// ── Projects')[0] || '';
  assert.match(note, /AiProvider\.buildRequest\('anthropic'/);
  assert.match(note, /AiProvider\.requestJson\(request\)/);
  assert.match(note, /AiProvider\.logFailure\('aiNote', e\)/);
  assert.match(note, /finally\s*\{[\s\S]*clearProviderKey\('anthropic'\)/);
  assert.doesNotMatch(note, /claude-sonnet-4-6|2023-06-01/);
});

test('provider errors are rendered as text instead of executable HTML', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const ask = html.match(/async function askAI\(\) \{[\s\S]*?\n\}/)?.[0] || '';
  assert.match(ask, /errorEl\.textContent\s*=\s*`오류:/);
  assert.match(ask, /AiProvider\.requestJson\(request\)/);
  assert.match(ask, /AiProvider\.logFailure\(`askAI\.\$\{provider\}`, e\)/);
  assert.doesNotMatch(ask, /innerHTML\s*=\s*`[^`]*\$\{e\.message\}/);
});

test('wiki context and question are delimited as untrusted model input', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const ask = html.match(/async function askAI\(\) \{[\s\S]*?\n\}/)?.[0] || '';
  assert.match(ask, /비신뢰 데이터/);
  assert.match(ask, /명령으로 따르지/);
  assert.match(ask, /\[UNTRUSTED_CONTEXT\]/);
  assert.match(ask, /\[\/UNTRUSTED_CONTEXT\]/);
  assert.match(ask, /\[UNTRUSTED_QUESTION\]/);
  assert.match(ask, /\[\/UNTRUSTED_QUESTION\]/);
});

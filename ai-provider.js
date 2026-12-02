// Builds provider-specific requests without persisting or logging API keys.
(function exposeAiProvider(root) {
  const PROVIDERS = {
    anthropic: {
      label: 'Anthropic',
      endpoint: 'https://api.anthropic.com/v1/messages',
      model: 'claude-sonnet-5-5',
    },
    openai: {
      label: 'OpenAI',
      endpoint: 'https://api.openai.com/v1/responses',
      model: 'gpt-6-luna',
    },
  };
  const DEFAULT_TIMEOUT_MS = 30_000;

  // Build a provider-specific request without persisting credentials.
  function buildRequest(provider, key, system, input) {
    if (!PROVIDERS[provider]) throw new Error('지원하지 않는 AI 제공자입니다.');
    if (!key) throw new Error(`${PROVIDERS[provider].label} API 키를 입력하세요.`);
    if (provider === 'anthropic') {
      return {
        url: PROVIDERS.anthropic.endpoint,
        options: {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': key,
            'anthropic-version': '2026-10-21',
            'anthropic-dangerous-direct-browser-access': 'true',
          },
          body: JSON.stringify({
            model: PROVIDERS.anthropic.model,
            max_tokens: 2500,
            thinking: { type: 'adaptive' },
            system,
            messages: [{ role: 'user', content: input }],
          }),
        },
      };
    }
    return {
      url: PROVIDERS.openai.endpoint,
      options: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: PROVIDERS.openai.model,
          max_output_tokens: 4000,
          store: false,
          instructions: system,
          input,
          text: {
            format: {
              type: 'json_schema',
              name: 'wiki_answer',
              strict: true,
              schema: {
                type: 'object',
                properties: {
                  answer: { type: 'string' },
                  keyPoints: { type: 'array', items: { type: 'string' } },
                  obsidian: { type: 'string' },
                },
                required: ['answer', 'keyPoints', 'obsidian'],
                additionalProperties: false,
              },
            },
          },
        }),
      },
    };
  }

  // Normalize visible text blocks across provider response formats.
  function responseText(provider, data) {
    if (provider === 'anthropic') {
      return (data?.content || [])
        .filter(item => item?.type === 'text')
        .map(item => item.text || '')
        .join('\n');
    }
    return (data?.output || [])
      .flatMap(item => item?.content || [])
      .filter(item => item?.type === 'output_text')
      .map(item => item.text || '')
      .join('\n');
  }

  // Classify provider failures into stable operator-facing categories.
  function classifyFailure(error) {
    const status = Number(error?.status || 0);
    if (error?.kind === 'timeout' || error?.name === 'AbortError') return 'timeout';
    if (status === 401 || status === 403) return 'auth';
    if (status === 429) return 'rate_limit';
    if (status >= 500) return 'provider';
    if (status >= 400) return 'request';
    if (error?.kind === 'response') return 'response';
    if (/Failed to fetch|NetworkError|network/i.test(String(error?.message || error))) return 'network';
    return 'unknown';
  }

  // Record one sanitized failure event without logging the request or credential.
  function logFailure(callSite, error, logger = root.console) {
    const requestId = error?.requestId ? ` request_id=${error.requestId}` : '';
    logger.error(`[${new Date().toISOString()}] ${callSite} ${classifyFailure(error)}${requestId}`, error);
  }

  // Execute a JSON provider request with a real abort-based timeout.
  async function requestJson(request, options = {}) {
    const fetchImpl = options.fetchImpl || root.fetch;
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const controller = new root.AbortController();
    const timeout = root.setTimeout(() => controller.abort(), timeoutMs);
    try {
      let response;
      try {
        response = await fetchImpl(request.url, {
          ...request.options,
          signal: controller.signal,
        });
      } catch (error) {
        if (error?.name !== 'AbortError') throw error;
        const timeoutError = new Error(`AI 공급자 요청이 ${timeoutMs}ms 후 시간 초과되었습니다.`, { cause: error });
        timeoutError.kind = 'timeout';
        throw timeoutError;
      }

      const requestId = response.headers?.get?.('request-id') || response.headers?.get?.('x-request-id') || '';
      const raw = await response.text();
      let data = {};
      if (raw) {
        try {
          data = JSON.parse(raw);
        } catch (cause) {
          const parseError = new Error(
            response.ok ? 'AI 공급자 응답을 JSON으로 해석하지 못했습니다.' : `HTTP ${response.status}`,
            { cause },
          );
          parseError.status = response.status;
          parseError.requestId = requestId;
          if (response.ok) parseError.kind = 'response';
          throw parseError;
        }
      }
      if (!response.ok) {
        const responseError = new Error(data?.error?.message || `HTTP ${response.status}`);
        responseError.status = response.status;
        responseError.requestId = requestId;
        throw responseError;
      }
      return data;
    } finally {
      root.clearTimeout(timeout);
    }
  }

  // Recover the requested string from a possibly truncated JSON object.
  function extractJsonString(text, property) {
    const match = new RegExp(`"${property}"\\s*:\\s*"`).exec(text);
    if (!match) return '';
    let result = '';
    for (let index = match.index + match[0].length; index < text.length; index += 1) {
      const char = text[index];
      if (char === '"') break;
      if (char !== '\\') {
        result += char;
        continue;
      }
      const escaped = text[index + 1];
      if (escaped === undefined) break;
      const replacements = { n: '\n', r: '\r', t: '\t', '"': '"', '\\': '\\', '/': '/' };
      if (escaped === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(index + 2, index + 6))) {
        result += String.fromCharCode(parseInt(text.slice(index + 2, index + 6), 16));
        index += 5;
      } else {
        result += replacements[escaped] ?? escaped;
        index += 1;
      }
    }
    return result;
  }

  // Parse the assistant payload while marking recovery output as truncated.
  function parseAssistantPayload(text) {
    const cleaned = String(text || '').replace(/```json|```/gi, '').trim();
    const candidates = [cleaned];
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
    for (const candidate of candidates) {
      try {
        const parsed = JSON.parse(candidate);
        if (parsed && typeof parsed.answer === 'string') {
          return {
            answer: parsed.answer,
            keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
            obsidian: typeof parsed.obsidian === 'string' ? parsed.obsidian : '',
            truncated: false,
          };
        }
      } catch { /* Try the next safe fallback. */ } // qa:allow CWE-390 - JSON parse of a recovery candidate failed; the next fallback below is tried
    }
    // Neither the full response nor its brace-trimmed substring parsed as
    // JSON -- this is the character-scan recovery path, reached when the
    // response was cut off (e.g. hit max_tokens) or otherwise malformed.
    // `truncated: true` lets the caller tell the user their answer may be
    // incomplete, instead of silently rendering a partial answer with no
    // key points/Obsidian note as if it were a complete, successful reply
    // (2026-09-26 independent review).
    const partialAnswer = extractJsonString(cleaned, 'answer');
    return { answer: partialAnswer || cleaned, keyPoints: [], obsidian: '', truncated: true };
  }

  const api = {
    PROVIDERS,
    buildRequest,
    responseText,
    classifyFailure,
    logFailure,
    requestJson,
    parseAssistantPayload,
  };
  root.AiProvider = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);

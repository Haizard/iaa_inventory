const DEFAULT_MODEL = 'gemini-2.5-flash';
const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const REQUEST_TIMEOUT_MS = 25_000;

export interface GeminiReply {
  text: string;
  model: string;
}

export interface GeminiOptions {
  /** Resolved at call time from the settings store, not read from env directly. */
  apiKey: string;
  model?: string;
  temperature?: number;
  maxOutputTokens?: number;
}

/** Error carrying the upstream HTTP status so routes can answer appropriately. */
export class GeminiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'GeminiError';
    this.status = status;
  }
}

const friendlyMessage = (status: number, upstream: string): string => {
  const lower = upstream.toLowerCase();

  if (status === 400 || status === 401 || status === 403) {
    if (lower.includes('api key') || lower.includes('api_key') || lower.includes('permission')) {
      return 'Google rejected the API key. Check that it is a valid Gemini key and that the Generative Language API is enabled.';
    }
    return upstream;
  }
  if (status === 404) {
    return 'That model is not available for this API key. Pick a different model in Settings.';
  }
  if (status === 429) {
    return 'Gemini rate limit reached. Wait a moment and try again.';
  }
  if (status >= 500) {
    return 'Gemini is temporarily unavailable. Try again shortly.';
  }
  return upstream;
};

const callGemini = async (
  apiKey: string,
  model: string,
  body: unknown
): Promise<any> => {
  const response = await fetch(`${BASE_URL}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const raw = await response.text();
  let payload: any = null;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const upstream = payload?.error?.message || `Gemini request failed with HTTP ${response.status}`;
    throw new GeminiError(friendlyMessage(response.status, upstream), response.status);
  }

  return payload;
};

const extractText = (payload: any): string =>
  (payload?.candidates ?? [])
    .map((candidate: any) => candidate?.content?.parts?.map((part: any) => part?.text || '').join(''))
    .filter(Boolean)
    .join('\n\n')
    .trim();

/**
 * Server-only Gemini text generation. The API key is never returned to the
 * browser or logged. Callers are responsible for passing only data the caller
 * is allowed to see.
 */
export async function generateGeminiText(
  systemInstruction: string,
  userPrompt: string,
  options: GeminiOptions
): Promise<GeminiReply> {
  const apiKey = options.apiKey?.trim();
  if (!apiKey) {
    throw new GeminiError('Gemini is not configured yet. Add an API key in Settings.', 503);
  }

  const model = options.model?.trim() || DEFAULT_MODEL;

  const payload = await callGemini(apiKey, model, {
    system_instruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature: options.temperature ?? 0.4,
      maxOutputTokens: options.maxOutputTokens ?? 1400,
    },
  });

  const text = extractText(payload);
  if (!text) {
    throw new GeminiError('Gemini returned an empty response. Try rephrasing the question.', 502);
  }

  return { text, model };
}

/**
 * Minimal round-trip used by the settings screen to prove a key works before it
 * is saved. Deliberately cheap: a two-word prompt and one output token.
 */
export async function testGeminiKey(apiKey: string, model?: string): Promise<{ ok: true; model: string }> {
  const key = apiKey?.trim();
  if (!key) {
    throw new GeminiError('Enter an API key first.', 400);
  }

  const resolvedModel = model?.trim() || DEFAULT_MODEL;
  await callGemini(key, resolvedModel, {
    contents: [{ role: 'user', parts: [{ text: 'Reply with the single word: ok' }] }],
    generationConfig: { temperature: 0, maxOutputTokens: 32 },
  });

  return { ok: true, model: resolvedModel };
}

const DEFAULT_MODEL = 'gemini-2.5-flash';
const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

export interface GeminiReply {
  text: string;
  model: string;
}

export const isGeminiConfigured = (): boolean => Boolean(process.env.GEMINI_API_KEY);

const getModel = (): string => process.env.GEMINI_MODEL || DEFAULT_MODEL;

/**
 * Server-only Gemini text generation. The API key is never returned to the
 * browser or logged. Callers are responsible for passing only data the caller
 * is allowed to see.
 */
export async function generateGeminiText(
  systemInstruction: string,
  userPrompt: string,
  options: { temperature?: number; maxOutputTokens?: number } = {}
): Promise<GeminiReply> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const model = getModel();
  const response = await fetch(`${BASE_URL}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: options.temperature ?? 0.4,
        maxOutputTokens: options.maxOutputTokens ?? 1400,
      },
    }),
  });

  const raw = await response.text();
  let payload: any = null;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message = payload?.error?.message || `Gemini request failed with HTTP ${response.status}`;
    throw new Error(message);
  }

  const text = payload?.candidates
    ?.map((candidate: any) =>
      candidate?.content?.parts?.map((part: any) => part?.text || '').join('')
    )
    .filter(Boolean)
    .join('\n\n')
    .trim();

  if (!text) {
    throw new Error('Gemini returned an empty response');
  }

  return { text, model };
}

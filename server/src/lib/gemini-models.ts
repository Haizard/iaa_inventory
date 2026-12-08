/**
 * Gemini text models that are available on the API free tier.
 *
 * Source: Google AI Studio model pages, "Pricing → Free Tier" (checked 2026-12-08):
 * - gemini-4-hydrogen: https://aistudio.google.com/docs/models/gemini-4-hydrogen
 * - gemini-3.8-flash: https://aistudio.google.com/docs/models/gemini-3.8-flash
 * - gemini-3.6-flash: https://aistudio.google.com/docs/models/gemini-3.6-flash
 * - gemini-3.5-flash-lite: https://aistudio.google.com/docs/models/gemini-3.5-flash-lite
 * - gemini-3.1-flash-lite: https://aistudio.google.com/docs/models/gemini-3.1-flash-lite
 *
 * Gemini 4 Carbon/Neon are paid-only, and Gemini 2.5/2.0 models are deprecated,
 * routed away, or shut down. Keeping them in the settings dropdown caused keys
 * on the free tier to fail with "model not found" / "not supported" errors.
 */

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const GEMINI_MODELS = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen — most capable free model' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash — strong reasoning, free' },
  { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash — balanced, free' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite — fast and lightweight (recommended)' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite — legacy lightweight fallback' },
] as const;

export type GeminiModelId = (typeof GEMINI_MODELS)[number]['id'];

export const GEMINI_MODEL_IDS: string[] = GEMINI_MODELS.map((model) => model.id);

/** Old IDs stored by earlier versions map to their current free-tier replacement. */
const LEGACY_MODEL_MAP: Record<string, string> = {
  'gemini-2.5-flash': 'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-2.5-pro': 'gemini-4-hydrogen',
  'gemini-2.0-flash': 'gemini-3.1-flash-lite',
  'gemini-2.0-flash-lite': 'gemini-3.1-flash-lite',
};

/** Normalizes a stored/env model while preserving genuinely custom model IDs. */
export const normalizeGeminiModel = (model: string | undefined | null): string => {
  const trimmed = (model || '').trim();
  if (!trimmed) return DEFAULT_GEMINI_MODEL;
  return LEGACY_MODEL_MAP[trimmed] || trimmed;
};

/** Candidate order used when a saved model is rejected by Google. */
export const geminiFallbackModels = (preferred?: string): string[] => {
  const candidates = [preferred, DEFAULT_GEMINI_MODEL, ...GEMINI_MODEL_IDS]
    .map(normalizeGeminiModel)
    .filter((id, index, all) => all.indexOf(id) === index);
  return candidates;
};

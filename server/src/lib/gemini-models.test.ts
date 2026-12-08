import { afterEach, describe, expect, it, vi } from 'vitest';
import { findWorkingGeminiModel } from './gemini';
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_IDS,
  geminiFallbackModels,
  normalizeGeminiModel,
} from './gemini-models';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Gemini free-tier model configuration', () => {
  it('does not offer retired Gemini 2.x models', () => {
    expect(GEMINI_MODEL_IDS).not.toContain('gemini-2.5-flash');
    expect(GEMINI_MODEL_IDS).not.toContain('gemini-2.5-pro');
    expect(GEMINI_MODEL_IDS).not.toContain('gemini-2.0-flash');
    expect(GEMINI_MODEL_IDS).toContain(DEFAULT_GEMINI_MODEL);
  });

  it('maps legacy saved models to their free-tier replacement', () => {
    expect(normalizeGeminiModel('gemini-2.5-flash')).toBe('gemini-3.5-flash-lite');
    expect(normalizeGeminiModel('gemini-2.5-pro')).toBe('gemini-4-hydrogen');
    expect(normalizeGeminiModel('gemini-2.0-flash')).toBe('gemini-3.1-flash-lite');
    expect(normalizeGeminiModel(undefined)).toBe(DEFAULT_GEMINI_MODEL);
  });

  it('puts the preferred model first and removes duplicates', () => {
    const candidates = geminiFallbackModels('gemini-4-hydrogen');
    expect(candidates[0]).toBe('gemini-4-hydrogen');
    expect(candidates).toContain(DEFAULT_GEMINI_MODEL);
    expect(new Set(candidates).size).toBe(candidates.length);
  });

  it('switches to a working free model when the preferred one is rejected', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target.includes('gemini-4-hydrogen')) {
        return new Response(
          JSON.stringify({ error: { message: 'models/gemini-4-hydrogen is not supported for this key' } }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await findWorkingGeminiModel('test-key', 'gemini-4-hydrogen');
    expect(result.model).toBe(DEFAULT_GEMINI_MODEL);
    expect(result.fallbackFrom).toBe('gemini-4-hydrogen');
  });

  it('does not hide an invalid API key behind model fallbacks', async () => {
    const fetchMock = vi.fn(async () => new Response(
      JSON.stringify({ error: { message: 'API key not valid. Please pass a valid API key.' } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    ));
    vi.stubGlobal('fetch', fetchMock);

    await expect(findWorkingGeminiModel('bad-key', 'gemini-4-hydrogen')).rejects.toThrow(/API key/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

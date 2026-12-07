import prisma from './prisma';
import { decryptSecret, encryptSecret, maskSecret } from './secret-box';

/**
 * Runtime configuration that an administrator can change from the UI.
 *
 * The Gemini API key is stored encrypted with AES-256-GCM. The encryption key is
 * derived from SETTINGS_ENCRYPTION_KEY (preferred) or JWT_SECRET, so the raw key
 * never sits in the database in plain text. Reads fall back to the environment so
 * an existing GEMINI_API_KEY deployment keeps working untouched, and a missing
 * settings table degrades to the environment instead of crashing the app.
 */

const AI_SETTING_KEY = 'ai.gemini';

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

/** Models offered in the settings UI. Any valid Gemini model id is accepted. */
export const GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash — fast and cheap (recommended)' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro — deeper reasoning, slower' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash — legacy fallback' },
];

export type AiKeySource = 'database' | 'environment' | 'none';

export interface AiConfig {
  apiKey: string;
  model: string;
  source: AiKeySource;
}

export interface AiSettingsView {
  configured: boolean;
  source: AiKeySource;
  model: string;
  /** Masked hint such as "••••••••4f2a". Never the real key. */
  keyPreview: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
  models: typeof GEMINI_MODELS;
}

interface StoredAiSettings {
  apiKey?: string;
  model?: string;
}

interface StoredRow {
  settings: StoredAiSettings;
  updatedAt: Date | null;
  updatedBy: string | null;
}

const readStored = async (): Promise<StoredRow | null> => {
  try {
    const row = await prisma.setting.findUnique({ where: { key: AI_SETTING_KEY } });
    if (!row) return null;

    let parsed: StoredAiSettings = {};
    try {
      parsed = JSON.parse(row.value) as StoredAiSettings;
    } catch {
      parsed = {};
    }

    const apiKey = parsed.apiKey ? decryptSecret(parsed.apiKey) ?? undefined : undefined;
    return {
      settings: { apiKey, model: parsed.model },
      updatedAt: row.updatedAt ?? null,
      updatedBy: row.updatedBy ?? null,
    };
  } catch (error) {
    // Missing table (migration not applied yet) or an unreachable database must
    // not take the whole app down — fall back to environment configuration.
    console.warn('[settings] could not read AI settings:', (error as Error).message);
    return null;
  }
};

const envKey = (): string => (process.env.GEMINI_API_KEY || '').trim();
const envModel = (): string => (process.env.GEMINI_MODEL || '').trim() || DEFAULT_GEMINI_MODEL;

/** Effective AI configuration: database value wins, environment is the fallback. */
export async function resolveAiConfig(): Promise<AiConfig> {
  const stored = await readStored();
  const databaseKey = stored?.settings.apiKey?.trim() || '';
  const fallbackKey = envKey();

  return {
    apiKey: databaseKey || fallbackKey,
    model: (stored?.settings.model || '').trim() || envModel(),
    source: databaseKey ? 'database' : fallbackKey ? 'environment' : 'none',
  };
}

/** Safe, non-secret view for the settings screen. */
export async function describeAiSettings(): Promise<AiSettingsView> {
  const stored = await readStored();
  const config = await resolveAiConfig();

  return {
    configured: Boolean(config.apiKey),
    source: config.source,
    model: config.model,
    keyPreview: config.apiKey ? maskSecret(config.apiKey) : null,
    updatedAt: stored?.updatedAt ? stored.updatedAt.toISOString() : null,
    updatedBy: stored?.updatedBy ?? null,
    models: GEMINI_MODELS,
  };
}

/**
 * Saves the API key and/or model. An empty `apiKey` leaves the stored key
 * untouched, so the admin can change the model without re-typing the secret.
 */
export async function saveAiSettings(
  input: { apiKey?: string; model?: string },
  updatedBy: string
): Promise<void> {
  const existing = await readStored();
  const nextKey = typeof input.apiKey === 'string' && input.apiKey.trim()
    ? input.apiKey.trim()
    : existing?.settings.apiKey;
  const nextModel = typeof input.model === 'string' && input.model.trim()
    ? input.model.trim()
    : existing?.settings.model;

  const value = JSON.stringify({
    apiKey: nextKey ? encryptSecret(nextKey) : undefined,
    model: nextModel,
  });

  await prisma.setting.upsert({
    where: { key: AI_SETTING_KEY },
    create: { key: AI_SETTING_KEY, value, updatedBy },
    update: { value, updatedBy },
  });
}

/** Removes the database override so the environment variable applies again. */
export async function clearAiSettings(): Promise<void> {
  await prisma.setting.deleteMany({ where: { key: AI_SETTING_KEY } });
}

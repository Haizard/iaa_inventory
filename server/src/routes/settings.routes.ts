import { Router, Response } from 'express';
import { authenticate, requirePermission, AuthRequest } from '../middleware/auth.middleware';
import {
  clearAiSettings,
  describeAiSettings,
  resolveAiConfig,
  saveAiSettings,
} from '../lib/settings';
import { findWorkingGeminiModel, GeminiError } from '../lib/gemini';

const router = Router();

const MAX_KEY_LENGTH = 200;
const MODEL_PATTERN = /^[A-Za-z0-9._-]+$/;

const messageFrom = (error: unknown): string =>
  error instanceof Error ? error.message : 'Unexpected error';

/** Every route here is admin-only and never returns the raw key. */
router.use(authenticate, requirePermission('settings.manage'));

/* ─────────────────────────── AI provider configuration ─────────────────────────── */

// GET /api/settings/ai — safe status for the settings screen
router.get('/ai', async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    res.json(await describeAiSettings());
  } catch (error) {
    console.error('[settings/ai]', messageFrom(error));
    res.status(500).json({ message: 'Could not read settings' });
  }
});

// POST /api/settings/ai/test — verify a key without saving it
router.post('/ai/test', async (req: AuthRequest, res: Response): Promise<void> => {
  const { apiKey, model } = req.body ?? {};

  if (apiKey !== undefined && (typeof apiKey !== 'string' || apiKey.length > MAX_KEY_LENGTH)) {
    res.status(400).json({ message: 'That API key looks invalid' });
    return;
  }
  if (model !== undefined && (typeof model !== 'string' || !MODEL_PATTERN.test(model))) {
    res.status(400).json({ message: 'That model name looks invalid' });
    return;
  }

  // No key supplied means "test whatever is currently configured".
  const current = await resolveAiConfig();
  const keyToTest = (typeof apiKey === 'string' && apiKey.trim()) || current.apiKey;

  if (!keyToTest) {
    res.status(400).json({ message: 'Enter a Gemini API key first' });
    return;
  }

  try {
    const result = await findWorkingGeminiModel(keyToTest, model || current.model);
    res.json({ ok: true, model: result.model, fallbackFrom: result.fallbackFrom });
  } catch (error) {
    console.error('[settings/ai/test]', messageFrom(error));
    const status = error instanceof GeminiError && error.status === 429 ? 429 : 400;
    res.status(status).json({ ok: false, message: messageFrom(error) });
  }
});

// PUT /api/settings/ai — save key and/or model (validated against Gemini first)
router.put('/ai', async (req: AuthRequest, res: Response): Promise<void> => {
  const { apiKey, model } = req.body ?? {};

  if (apiKey !== undefined && typeof apiKey !== 'string') {
    res.status(400).json({ message: 'That API key looks invalid' });
    return;
  }
  if (typeof apiKey === 'string' && apiKey.length > MAX_KEY_LENGTH) {
    res.status(400).json({ message: 'That API key is too long' });
    return;
  }
  if (model !== undefined && (typeof model !== 'string' || !MODEL_PATTERN.test(model))) {
    res.status(400).json({ message: 'That model name looks invalid' });
    return;
  }
  if (!apiKey?.trim() && !model?.trim()) {
    res.status(400).json({ message: 'Provide an API key or a model' });
    return;
  }

  const current = await resolveAiConfig();

  // Prove the key before storing it. If a model saved by an older version was
  // retired by Google, keep the key and pick the first free model that works.
  let resolvedModel = model?.trim() || current.model;
  try {
    const result = await findWorkingGeminiModel(apiKey?.trim() || current.apiKey, resolvedModel);
    resolvedModel = result.model;
  } catch (error) {
    console.error('[settings/ai] key rejected:', messageFrom(error));
    res.status(400).json({ message: messageFrom(error) });
    return;
  }

  try {
    await saveAiSettings({ apiKey, model: resolvedModel }, req.user!.email);
    res.json(await describeAiSettings());
  } catch (error) {
    console.error('[settings/ai]', messageFrom(error));
    res.status(500).json({
      message: 'Could not save settings. Make sure the latest database migration has been applied.',
    });
  }
});

// DELETE /api/settings/ai — drop the stored override, fall back to the environment
router.delete('/ai', async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    await clearAiSettings();
    res.json(await describeAiSettings());
  } catch (error) {
    console.error('[settings/ai]', messageFrom(error));
    res.status(500).json({ message: 'Could not clear settings' });
  }
});

export default router;

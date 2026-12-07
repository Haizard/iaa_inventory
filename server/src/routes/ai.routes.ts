import { Router, Request, Response } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth.middleware';
import { generateGeminiText, GeminiError } from '../lib/gemini';
import { resolveAiConfig } from '../lib/settings';
import { buildStaffContext, buildPublicSellerContext, stringifyContext } from '../lib/ai-context';
import {
  STAFF_ROLES,
  findStaffRole,
  buildStaffSystemPrompt,
  PUBLIC_SELLER_SYSTEM_PROMPT,
  type StaffRoleDefinition,
} from '../lib/ai-roles';

const router = Router();

const MAX_MESSAGE_LENGTH = 2000;

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

const cleanHistory = (value: unknown): ChatTurn[] => {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (turn): turn is ChatTurn =>
        Boolean(turn) &&
        (turn as ChatTurn).role !== undefined &&
        ((turn as ChatTurn).role === 'user' || (turn as ChatTurn).role === 'assistant') &&
        typeof (turn as ChatTurn).content === 'string'
    )
    .slice(-8)
    .map((turn) => ({ role: turn.role, content: turn.content.slice(0, MAX_MESSAGE_LENGTH) }));
};

const historyToText = (history: ChatTurn[]): string =>
  history.length
    ? history
        .map((turn) => `${turn.role === 'user' ? 'User' : 'Assistant'}: ${turn.content}`)
        .join('\n')
    : '(no previous turns)';

const canUseRole = (
  role: StaffRoleDefinition,
  user: { roleName: string; isSystem: boolean; permissions: string[] }
): boolean => {
  if (user.isSystem || user.roleName === 'Administrator') return true;
  if (role.requireAny.length === 0) return true;
  return role.requireAny.some((permission) => user.permissions.includes(permission));
};

const messagesFrom = (error: unknown): string =>
  error instanceof Error ? error.message : 'Unexpected error';

/**
 * Upstream failures are reported as 502 (the AI provider failed, not the client),
 * except rate limiting which is genuinely a 429 for the caller.
 */
const statusFrom = (error: unknown): number => {
  if (error instanceof GeminiError && error.status === 429) return 429;
  if (error instanceof GeminiError && error.status === 503) return 503;
  return 502;
};

/* ─────────────────────────── staff: role catalogue ─────────────────────────── */

// GET /api/ai/roles — which AI roles the signed-in user may use
router.get('/roles', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  const user = req.user!;
  const ai = await resolveAiConfig();
  res.json({
    configured: Boolean(ai.apiKey),
    roles: STAFF_ROLES.filter((role) => canUseRole(role, user)).map((role) => ({
      key: role.key,
      label: role.label,
      tagline: role.tagline,
      suggestions: role.suggestions,
    })),
  });
});

/* ─────────────────────────── staff: chat ─────────────────────────── */

// POST /api/ai/staff/chat  { role, message, history? }
router.post('/staff/chat', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  const user = req.user!;
  const { role: roleKey, message, history } = req.body ?? {};

  const definition = findStaffRole(String(roleKey || 'assistant'));
  if (!definition) {
    res.status(400).json({ message: 'Unknown AI role' });
    return;
  }
  if (!canUseRole(definition, user)) {
    res.status(403).json({ message: 'You do not have access to this AI role' });
    return;
  }
  if (typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ message: 'Enter a question' });
    return;
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    res.status(400).json({ message: `Question is too long (max ${MAX_MESSAGE_LENGTH} characters)` });
    return;
  }
  const ai = await resolveAiConfig();
  if (!ai.apiKey) {
    res.status(503).json({
      message: 'The AI assistant is not configured yet. Ask an administrator to add a Gemini API key in Settings.',
    });
    return;
  }

  try {
    const fullContext = await buildStaffContext();
    const scoped: Record<string, unknown> = {
      generatedAt: fullContext.generatedAt,
      company: 'Midrock Hardware Ltd — Arusha, Tanzania',
      currency: fullContext.money.currency,
    };
    for (const section of definition.contextSections) {
      scoped[section] = (fullContext as Record<string, unknown>)[section];
    }

    const systemInstruction = buildStaffSystemPrompt(definition, {
      name: user.email.split('@')[0],
      role: user.roleName,
    });

    const prompt = `DATA (read-only snapshot, generated ${fullContext.generatedAt}):
${stringifyContext(scoped)}

PREVIOUS CONVERSATION:
${historyToText(cleanHistory(history))}

USER QUESTION:
${message.trim()}`;

    const reply = await generateGeminiText(systemInstruction, prompt, {
      apiKey: ai.apiKey,
      model: ai.model,
      temperature: 0.35,
    });

    res.json({
      role: definition.key,
      answer: reply.text,
      model: reply.model,
      usedSections: definition.contextSections,
      generatedAt: fullContext.generatedAt,
    });
  } catch (error) {
    console.error('[ai/staff/chat]', messagesFrom(error));
    res.status(statusFrom(error)).json({ message: messagesFrom(error) });
  }
});

/* ─────────────────────────── public seller chatbot ─────────────────────────── */

// Simple in-memory rate limit: the seller endpoint is public, so a runaway
// script must not be able to burn the Gemini quota. Per Vercel instance only.
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 12;
const hits = new Map<string, { count: number; resetAt: number }>();

const clientKey = (req: Request): string => {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.socket.remoteAddress || 'unknown';
  return ip;
};

const isRateLimited = (key: string): boolean => {
  const now = Date.now();
  if (hits.size > 5000) {
    for (const [entryKey, entry] of hits) {
      if (entry.resetAt < now) hits.delete(entryKey);
    }
  }
  const entry = hits.get(key);
  if (!entry || entry.resetAt < now) {
    hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_REQUESTS_PER_WINDOW;
};

// GET /api/ai/public/status
router.get('/public/status', async (_req: Request, res: Response): Promise<void> => {
  const ai = await resolveAiConfig();
  res.json({
    configured: Boolean(ai.apiKey),
    greeting:
      'Karibu! I am the Midrock Hardware assistant. Tell me what you are building or fixing and I will recommend the right materials, prices and availability.',
    quickReplies: [
      'I am building a house — what do I need to start?',
      'Do you have roofing sheets in stock?',
      'What is the cheapest cement per bag?',
      'Can I get a quote for a contractor order?',
    ],
  });
});

// POST /api/ai/public/chat  { message, history? }
router.post('/public/chat', async (req: Request, res: Response): Promise<void> => {
  const { message, history } = req.body ?? {};

  if (typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ message: 'Ask a question about our products' });
    return;
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    res.status(400).json({ message: 'Question is too long, please shorten it' });
    return;
  }
  const ai = await resolveAiConfig();
  if (!ai.apiKey) {
    res.status(503).json({
      message: 'Chat is temporarily unavailable. Call +255 712 000 000 and our team will help you.',
    });
    return;
  }
  if (isRateLimited(clientKey(req))) {
    res.status(429).json({ message: 'Too many messages. Please wait a minute and try again.' });
    return;
  }

  try {
    const context = await buildPublicSellerContext();
    const prompt = `CATALOGUE (products currently published online, generated ${context.generatedAt}):
${stringifyContext(context.products)}

PREVIOUS CONVERSATION:
${historyToText(cleanHistory(history))}

CUSTOMER MESSAGE:
${message.trim()}`;

    const reply = await generateGeminiText(PUBLIC_SELLER_SYSTEM_PROMPT, prompt, {
      apiKey: ai.apiKey,
      model: ai.model,
      temperature: 0.5,
      maxOutputTokens: 900,
    });

    res.json({ answer: reply.text, model: reply.model });
  } catch (error) {
    console.error('[ai/public/chat]', messagesFrom(error));
    const status = statusFrom(error);
    res.status(status).json({
      message:
        status === 429
          ? 'Too many messages. Please wait a minute and try again.'
          : 'Our assistant is busy right now. Please try again or call +255 712 000 000.',
    });
  }
});

export default router;

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Sparkle, PaperPlaneRight, Robot, Brain, Wallet, Storefront, MagnifyingGlass,
  ChartLineUp, ArrowClockwise, Warning, User, Copy, Check,
} from '@phosphor-icons/react';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth.store';
import { usePermissions } from '@/hooks/use-permissions';

interface AiRole {
  key: string;
  label: string;
  tagline: string;
  suggestions: string[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  usedSections?: string[];
  error?: boolean;
}

const ROLE_ICONS: Record<string, typeof Sparkle> = {
  assistant: Storefront,
  business_partner: Brain,
  finance: Wallet,
  operations: MagnifyingGlass,
  hr_audit: User,
  investor: ChartLineUp,
};

const ROLE_ACCENT: Record<string, string> = {
  assistant: 'text-sky-300 bg-sky-500/15',
  business_partner: 'text-violet-300 bg-violet-500/15',
  finance: 'text-emerald-300 bg-emerald-500/15',
  operations: 'text-amber-300 bg-amber-500/15',
  hr_audit: 'text-rose-300 bg-rose-500/15',
  investor: 'text-indigo-300 bg-indigo-500/15',
};

const newId = () => Math.random().toString(36).slice(2);

/** Very small markdown renderer: headings, bullets, bold and tables. */
function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-3 text-sm leading-relaxed text-white/80">
      {blocks.map((block, index) => {
        const lines = block.split('\n');

        if (lines.every((line) => line.trim().startsWith('|'))) {
          const rows = lines
            .filter((line) => !/^\s*\|[\s|:-]+\|\s*$/.test(line))
            .map((line) => line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim()));
          if (!rows.length) return null;
          const [head, ...body] = rows;
          return (
            <div key={index} className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/5 text-white/60">
                  <tr>{head.map((cell, i) => <th key={i} className="px-3 py-2 font-semibold">{cell}</th>)}</tr>
                </thead>
                <tbody>
                  {body.map((row, r) => (
                    <tr key={r} className="border-t border-white/5">
                      {row.map((cell, c) => <td key={c} className="px-3 py-2 text-white/70">{inline(cell)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (lines.every((line) => /^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line))) {
          return (
            <ul key={index} className="space-y-1.5">
              {lines.map((line, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400/70" />
                  <span>{inline(line.replace(/^\s*(?:[-*]|\d+\.)\s+/, ''))}</span>
                </li>
              ))}
            </ul>
          );
        }

        const heading = block.match(/^(#{1,4})\s+(.*)$/);
        if (heading) {
          return <p key={index} className="text-sm font-bold text-white">{inline(heading[2])}</p>;
        }

        return <p key={index}>{inline(block)}</p>;
      })}
    </div>
  );
}

function inline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-semibold text-white">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={i} className="rounded bg-white/10 px-1 py-0.5 text-[12px] text-blue-200">{part.slice(1, -1)}</code>;
    }
    return <span key={i}>{part}</span>;
  });
}

export default function AiAssistantPage() {
  const user = useAuthStore((s) => s.user);
  const perms = usePermissions();

  const [activeRole, setActiveRole] = useState<string>('assistant');
  const [threads, setThreads] = useState<Record<string, ChatMessage[]>>({});
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data, isLoading } = useQuery<{ configured: boolean; roles: AiRole[] }>({
    queryKey: ['ai-roles'],
    queryFn: () => api.get('/ai/roles').then((r) => r.data),
    staleTime: 5 * 60_000,
  });

  const roles = data?.roles ?? [];
  const configured = data?.configured ?? false;
  const role = useMemo(
    () => roles.find((item) => item.key === activeRole) ?? roles[0],
    [roles, activeRole]
  );
  const messages = threads[role?.key ?? 'assistant'] ?? [];

  useEffect(() => {
    if (roles.length && !roles.some((item) => item.key === activeRole)) {
      setActiveRole(roles[0].key);
    }
  }, [roles, activeRole]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length, sending, activeRole]);

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || !role || sending || !configured) return;

    const key = role.key;
    const history = (threads[key] ?? []).map((m) => ({ role: m.role, content: m.content }));
    const userMessage: ChatMessage = { id: newId(), role: 'user', content: text };

    setThreads((prev) => ({ ...prev, [key]: [...(prev[key] ?? []), userMessage] }));
    setInput('');
    setSending(true);

    try {
      const response = await api.post('/ai/staff/chat', { role: key, message: text, history });
      setThreads((prev) => ({
        ...prev,
        [key]: [
          ...(prev[key] ?? []),
          {
            id: newId(),
            role: 'assistant',
            content: response.data.answer,
            model: response.data.model,
            usedSections: response.data.usedSections,
          },
        ],
      }));
    } catch (error: any) {
      setThreads((prev) => ({
        ...prev,
        [key]: [
          ...(prev[key] ?? []),
          {
            id: newId(),
            role: 'assistant',
            error: true,
            content: error?.response?.data?.message || 'The assistant could not answer. Please try again.',
          },
        ],
      }));
    } finally {
      setSending(false);
    }
  };

  const copy = async (message: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      /* clipboard blocked — ignore */
    }
  };

  const clearThread = () => {
    if (!role) return;
    setThreads((prev) => ({ ...prev, [role.key]: [] }));
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-violet-500/30 border-t-violet-500" />
      </div>
    );
  }

  const RoleIcon = ROLE_ICONS[role?.key ?? 'assistant'] ?? Sparkle;

  return (
    <div className="flex h-[calc(100vh-3rem)] flex-col gap-4 lg:flex-row">

      {/* Role rail */}
      <aside className="shrink-0 lg:w-64">
        <div className="glass rounded-2xl p-3">
          <div className="mb-3 flex items-center gap-2 px-2 pt-1">
            <Sparkle size={16} weight="fill" className="text-violet-300" />
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/40">AI teammates</p>
          </div>
          <div className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible">
            {roles.map((item) => {
              const Icon = ROLE_ICONS[item.key] ?? Sparkle;
              const active = item.key === role?.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setActiveRole(item.key)}
                  className={cn(
                    'flex min-w-[190px] items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-all lg:min-w-0',
                    active ? 'bg-white/10 ring-1 ring-white/15' : 'hover:bg-white/5'
                  )}
                >
                  <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', ROLE_ACCENT[item.key] ?? 'bg-white/10 text-white')}>
                    <Icon size={17} weight="bold" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-white/90">{item.label}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-white/40">{item.tagline}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="glass mt-3 hidden rounded-2xl p-4 lg:block">
          <p className="text-[10px] font-bold uppercase tracking-widest text-white/35">Access</p>
          <p className="mt-2 text-xs leading-relaxed text-white/45">
            Signed in as <span className="text-white/70">{user?.name}</span> · {perms.role}.
            The assistant only sees the data sections your role allows, and it can never change records.
          </p>
        </div>
      </aside>

      {/* Chat panel */}
      <section className="glass flex min-h-0 flex-1 flex-col rounded-2xl">
        <header className="flex items-center gap-3 border-b border-white/8 px-5 py-4">
          <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl', ROLE_ACCENT[role?.key ?? 'assistant'])}>
            <RoleIcon size={20} weight="bold" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-white">{role?.label ?? 'AI Assistant'}</p>
            <p className="truncate text-[11px] text-white/40">{role?.tagline}</p>
          </div>
          {messages.length > 0 && (
            <button
              onClick={clearThread}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-white/50 transition-colors hover:bg-white/10 hover:text-white"
            >
              <ArrowClockwise size={13} /> New chat
            </button>
          )}
        </header>

        {!configured && (
          <div className="mx-5 mt-4 flex items-start gap-3 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200">
            <Warning size={16} weight="bold" className="mt-0.5 shrink-0" />
            <span>
              The AI is not configured. An administrator must add <code className="rounded bg-black/30 px-1">GEMINI_API_KEY</code> to the
              server environment (and redeploy), then this console will work.
            </span>
          </div>
        )}

        <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <span className={cn('flex h-14 w-14 items-center justify-center rounded-2xl', ROLE_ACCENT[role?.key ?? 'assistant'])}>
                <RoleIcon size={28} weight="bold" />
              </span>
              <p className="mt-4 text-base font-semibold text-white">{role?.label} is ready</p>
              <p className="mt-1 max-w-md text-xs text-white/45">
                Ask about stock, shelves, sales, money or strategy. Answers are grounded in the live inventory
                database — and the assistant can only read.
              </p>
              <div className="mt-5 grid w-full max-w-xl gap-2 sm:grid-cols-2">
                {role?.suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    disabled={!configured}
                    onClick={() => send(suggestion)}
                    className="rounded-xl border border-white/10 bg-white/4 px-3 py-2.5 text-left text-xs text-white/70 transition-all hover:border-white/20 hover:bg-white/8 hover:text-white disabled:opacity-40"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message) => (
              <div key={message.id} className={cn('flex gap-3', message.role === 'user' && 'justify-end')}>
                {message.role === 'assistant' && (
                  <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', message.error ? 'bg-rose-500/15 text-rose-300' : ROLE_ACCENT[role?.key ?? 'assistant'])}>
                    {message.error ? <Warning size={16} weight="bold" /> : <Robot size={16} weight="bold" />}
                  </span>
                )}
                <div className={cn('max-w-[85%]', message.role === 'user' && 'rounded-2xl rounded-br-md bg-blue-600/25 px-4 py-2.5 ring-1 ring-blue-400/20')}>
                  {message.role === 'user' ? (
                    <p className="whitespace-pre-wrap text-sm text-white/90">{message.content}</p>
                  ) : (
                    <div className={cn('rounded-2xl rounded-bl-md bg-white/5 px-4 py-3 ring-1 ring-white/8', message.error && 'ring-rose-400/25')}>
                      <RichText text={message.content} />
                      {!message.error && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/8 pt-2 text-[10px] text-white/30">
                          {message.model && <span className="rounded-full bg-white/5 px-2 py-0.5">{message.model}</span>}
                          {message.usedSections && <span>{message.usedSections.length} live data sections</span>}
                          <button
                            onClick={() => copy(message)}
                            className="ml-auto flex items-center gap-1 rounded px-1.5 py-0.5 text-white/40 transition-colors hover:bg-white/10 hover:text-white"
                          >
                            {copiedId === message.id ? <Check size={12} /> : <Copy size={12} />}
                            {copiedId === message.id ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                {message.role === 'user' && (
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/20 text-xs font-bold text-blue-200">
                    {user?.name?.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
            ))
          )}

          {sending && (
            <div className="flex gap-3">
              <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', ROLE_ACCENT[role?.key ?? 'assistant'])}>
                <Robot size={16} weight="bold" />
              </span>
              <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md bg-white/5 px-4 py-3 ring-1 ring-white/8">
                {[0, 150, 300].map((delay) => (
                  <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/50" style={{ animationDelay: `${delay}ms` }} />
                ))}
                <span className="ml-2 text-[11px] text-white/40">Reading live inventory…</span>
              </div>
            </div>
          )}
        </div>

        <footer className="border-t border-white/8 p-3">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
            className="flex items-end gap-2"
          >
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  send();
                }
              }}
              rows={1}
              disabled={!configured}
              placeholder={configured ? `Message ${role?.label ?? 'AI'}…` : 'AI not configured'}
              className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder:text-white/30 focus:border-blue-400/40 focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!configured || sending || !input.trim()}
              className="btn-glow flex h-11 w-11 items-center justify-center rounded-xl text-white transition-all disabled:opacity-40"
            >
              <PaperPlaneRight size={18} weight="fill" />
            </button>
          </form>
          <p className="mt-2 px-1 text-[10px] text-white/25">
            Read-only · answers can be wrong, verify money and stock before acting · Enter to send, Shift+Enter for a new line
          </p>
        </footer>
      </section>
    </div>
  );
}

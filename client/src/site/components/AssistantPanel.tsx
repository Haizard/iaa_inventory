import { useEffect, useRef, useState } from 'react';
import { Check, Copy, PaperPlaneRight, Phone, Sparkle, Warning, X } from '@phosphor-icons/react';
import api from '@/lib/api';
import { cn } from '@/lib/utils';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  error?: boolean;
}

const START_SUGGESTIONS = [
  'I am building a house — what do I need to start?',
  'Do you have roofing sheets in stock?',
  'I need cement for a slab — how many bags?',
  'Can I get a quote for a contractor order?',
];

const newId = () => Math.random().toString(36).slice(2);

function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} className="font-semibold text-white">{part.slice(2, -2)}</strong>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-2.5 text-sm leading-relaxed">
      {blocks.map((block, index) => {
        const lines = block.split('\n').filter((line) => line.trim());
        if (lines.length > 1 && lines.every((line) => /^\s*(?:[-*]|\d+\.)\s+/.test(line))) {
          return (
            <ul key={index} className="space-y-1.5">
              {lines.map((line, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400/80" />
                  <span>{inline(line.replace(/^\s*(?:[-*]|\d+\.)\s+/, ''))}</span>
                </li>
              ))}
            </ul>
          );
        }
        return <p key={index} className="whitespace-pre-wrap">{inline(block)}</p>;
      })}
    </div>
  );
}

/**
 * Storefront AI chat: greeting, transcript, quick replies and composer.
 * Used both by the floating assistant panel and the /assistant page.
 */
export default function AssistantPanel({
  className = '',
  onClose,
}: {
  className?: string;
  onClose?: () => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<{ configured: boolean; greeting: string; quickReplies: string[] } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .get('/ai/public/status')
      .then((response) => setStatus(response.data))
      .catch(() =>
        setStatus({
          configured: false,
          greeting: 'Karibu! I am the Midrock Hardware assistant. Tell me what you are building or fixing.',
          quickReplies: START_SUGGESTIONS,
        })
      );
  }, []);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length, sending]);

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || sending) return;

    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { id: newId(), role: 'user', content: text }]);
    setInput('');
    setSending(true);

    try {
      const response = await api.post('/ai/public/chat', { message: text, history });
      setMessages((prev) => [...prev, { id: newId(), role: 'assistant', content: response.data.answer }]);
    } catch (error: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: newId(),
          role: 'assistant',
          error: true,
          content: error?.response?.data?.message || 'Our assistant is busy right now. Please try again.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const copy = async (message: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(message.id);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* ignore */
    }
  };

  const quickReplies = status?.quickReplies ?? START_SUGGESTIONS;

  return (
    <div
      className={cn(
        'flex min-h-0 flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#070b16]/92 backdrop-blur-xl',
        className
      )}
    >
      <header className="flex items-center gap-3 border-b border-white/8 px-5 py-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/30 to-teal-500/20 text-emerald-300 ring-1 ring-emerald-400/30">
          <Sparkle size={20} weight="fill" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white">Midrock Assistant</p>
          <p className="flex items-center gap-1.5 text-[11px] text-white/45">
            <span className={cn('h-1.5 w-1.5 rounded-full', status?.configured === false ? 'bg-amber-400' : 'bg-emerald-400')} />
            Online · product advice &amp; pricing
          </p>
        </div>
        <a
          href="tel:+255712000000"
          className="flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-white/60 hover:bg-white/10 hover:text-white"
        >
          <Phone size={13} weight="bold" /> Call
        </a>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close assistant"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X size={15} weight="bold" />
          </button>
        )}
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
        <div className="flex gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
            <Sparkle size={16} weight="fill" />
          </span>
          <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-white/8 bg-white/5 px-4 py-3 text-white/80">
            <RichText text={status?.greeting ?? 'Karibu! Tell me what you are building or fixing and I will recommend the right materials, prices and availability.'} />
          </div>
        </div>

        {messages.map((message) => (
          <div key={message.id} className={cn('flex gap-3', message.role === 'user' && 'justify-end')}>
            {message.role === 'assistant' && (
              <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', message.error ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300')}>
                {message.error ? <Warning size={16} weight="bold" /> : <Sparkle size={16} weight="fill" />}
              </span>
            )}
            <div className={cn('max-w-[85%]', message.role === 'user' && 'rounded-2xl rounded-br-md border border-emerald-400/25 bg-emerald-500/15 px-4 py-2.5')}>
              {message.role === 'user' ? (
                <p className="whitespace-pre-wrap text-sm text-white">{message.content}</p>
              ) : (
                <div className="rounded-2xl rounded-bl-md border border-white/8 bg-white/5 px-4 py-3 text-white/80">
                  <RichText text={message.content} />
                  {!message.error && (
                    <button
                      onClick={() => copy(message)}
                      className="mt-3 flex items-center gap-1 border-t border-white/8 pt-2 text-[10px] text-white/35 hover:text-white"
                    >
                      {copied === message.id ? <Check size={12} /> : <Copy size={12} />}
                      {copied === message.id ? 'Copied' : 'Copy'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {messages.length === 0 && (
          <div className="mt-2 flex flex-wrap gap-2 pl-11">
            {quickReplies.map((reply) => (
              <button
                key={reply}
                onClick={() => send(reply)}
                className="rounded-full border border-white/12 bg-white/4 px-3 py-1.5 text-[11px] text-white/60 transition-colors hover:border-emerald-400/40 hover:bg-emerald-500/10 hover:text-white"
              >
                {reply}
              </button>
            ))}
          </div>
        )}

        {sending && (
          <div className="flex gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
              <Sparkle size={16} weight="fill" />
            </span>
            <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-white/8 bg-white/5 px-4 py-3">
              {[0, 150, 300].map((delay) => (
                <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/50" style={{ animationDelay: `${delay}ms` }} />
              ))}
              <span className="ml-2 text-[11px] text-white/40">Checking the catalogue…</span>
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
            placeholder="Tell me what you need…"
            className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-white/12 bg-white/5 px-4 py-3 text-sm text-white placeholder:text-white/30 focus:border-emerald-400/40 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send message"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500 text-white transition-all hover:bg-emerald-400 disabled:opacity-40"
          >
            <PaperPlaneRight size={18} weight="fill" />
          </button>
        </form>
        <p className="mt-2 px-1 text-[10px] text-white/25">
          Prices are indicative and checked live · no payment is taken in chat · confirm final totals with our team
        </p>
      </footer>
    </div>
  );
}

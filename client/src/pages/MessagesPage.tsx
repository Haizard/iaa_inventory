import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  EnvelopeSimple,
  MagnifyingGlass,
  PaperPlaneTilt,
  CheckCircle,
  Clock,
  Trash,
  EnvelopeOpen,
} from '@phosphor-icons/react';
import api from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import { usePermissions } from '@/hooks/use-permissions';

interface Message {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  message: string;
  status: 'NEW' | 'READ' | 'RESOLVED';
  handledAt: string | null;
  createdAt: string;
}

const FILTERS: { key: string; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'NEW', label: 'New' },
  { key: 'READ', label: 'Read' },
  { key: 'RESOLVED', label: 'Resolved' },
];

const STATUS_STYLE: Record<string, string> = {
  NEW: 'bg-amber-500/15 text-amber-300 border-amber-400/25',
  READ: 'bg-blue-500/15 text-blue-300 border-blue-400/25',
  RESOLVED: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25',
};

export default function MessagesPage() {
  const qc = useQueryClient();
  const perms = usePermissions();
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const { data: messages = [], isLoading } = useQuery<Message[]>({
    queryKey: ['contact-messages', filter, search],
    queryFn: () =>
      api
        .get('/contact', {
          params: {
            status: filter === 'ALL' ? undefined : filter,
            search: search || undefined,
          },
        })
        .then((r) => r.data),
  });

  const { data: summary } = useQuery<{ counts: Record<string, number>; unread: number; total: number }>({
    queryKey: ['contact-summary'],
    queryFn: () => api.get('/contact/summary').then((r) => r.data),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['contact-messages'] });
    qc.invalidateQueries({ queryKey: ['contact-summary'] });
  };

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/contact/${id}`, { status }),
    onSuccess: () => invalidate(),
    onError: (err: any) =>
      toast({ title: err.response?.data?.message || 'Error', variant: 'destructive' }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/contact/${id}`),
    onSuccess: () => {
      invalidate();
      toast({ title: 'Message deleted' });
    },
    onError: (err: any) =>
      toast({ title: err.response?.data?.message || 'Error', variant: 'destructive' }),
  });

  const openMessage = (message: Message) => {
    const next = openId === message.id ? null : message.id;
    setOpenId(next);
    if (next && message.status === 'NEW' && perms.canEditCustomer) {
      statusMutation.mutate({ id: message.id, status: 'READ' });
    }
  };

  const counts = summary?.counts ?? {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Messages</h1>
        <p className="mt-0.5 text-xs text-white/50">
          Enquiries sent through the website contact form
        </p>
      </div>

      {/* counters */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'New', value: counts.NEW ?? 0, tone: 'glass-amber', icon: Clock, color: 'text-amber-300' },
          { label: 'Read', value: counts.READ ?? 0, tone: 'glass-blue', icon: EnvelopeOpen, color: 'text-blue-300' },
          { label: 'Resolved', value: counts.RESOLVED ?? 0, tone: 'glass-emerald', icon: CheckCircle, color: 'text-emerald-300' },
        ].map((card) => (
          <div key={card.label} className={`glass ${card.tone} rounded-2xl p-4`}>
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-white/8">
              <card.icon size={17} weight="bold" className={card.color} />
            </div>
            <p className="text-xl font-bold leading-none text-white">{card.value}</p>
            <p className="mt-2 text-[10px] font-semibold uppercase tracking-widest text-white/40">
              {card.label}
            </p>
          </div>
        ))}
      </div>

      {/* filters */}
      <div className="glass flex flex-wrap items-center gap-3 rounded-2xl p-4">
        <div className="flex gap-1.5">
          {FILTERS.map((option) => (
            <button
              key={option.key}
              onClick={() => setFilter(option.key)}
              className={`h-8 rounded-xl px-3 text-xs font-semibold transition-all ${
                filter === option.key
                  ? 'bg-white/15 text-white'
                  : 'text-white/45 hover:bg-white/8 hover:text-white/80'
              }`}
            >
              {option.label}
              {option.key !== 'ALL' && counts[option.key] ? ` (${counts[option.key]})` : ''}
            </button>
          ))}
        </div>
        <div className="relative ml-auto w-full max-w-xs">
          <MagnifyingGlass
            size={16}
            weight="bold"
            className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30"
          />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, email or text…"
            className="input-glass h-9 w-full rounded-xl pl-9 pr-3 text-sm"
          />
        </div>
      </div>

      {/* list */}
      <div className="glass overflow-hidden rounded-2xl">
        {isLoading ? (
          <div className="flex justify-center py-16">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500/30 border-t-blue-400" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-white/25">
            <EnvelopeSimple size={44} weight="bold" className="mb-3 opacity-40" />
            <p className="text-sm">No messages here yet</p>
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {messages.map((message) => {
              const expanded = openId === message.id;
              return (
                <div key={message.id}>
                  <button
                    onClick={() => openMessage(message)}
                    className="flex w-full items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-white/4"
                  >
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/8">
                      <EnvelopeSimple size={16} weight="bold" className="text-white/50" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-white/90">{message.name}</span>
                        <span className="text-[11px] text-white/35">{message.email}</span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${STATUS_STYLE[message.status]}`}
                        >
                          {message.status}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-white/55">
                        {message.subject ? `${message.subject} — ` : ''}
                        {message.message}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-white/30">
                      {formatDate(message.createdAt)}
                    </span>
                  </button>

                  {expanded && (
                    <div className="border-t border-white/5 bg-black/20 px-5 py-4">
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-white/75">
                        {message.message}
                      </p>
                      {message.phone && (
                        <p className="mt-3 text-xs text-white/40">Phone: {message.phone}</p>
                      )}
                      <div className="mt-4 flex flex-wrap gap-2">
                        <a
                          href={`mailto:${message.email}?subject=${encodeURIComponent(
                            `Re: ${message.subject ?? 'Your enquiry'}`
                          )}`}
                          className="flex h-8 items-center gap-1.5 rounded-xl bg-blue-500/20 px-3 text-xs font-semibold text-blue-200 border border-blue-400/30 transition-all hover:bg-blue-500/30"
                        >
                          <PaperPlaneTilt size={14} weight="bold" /> Reply by email
                        </a>
                        {perms.canEditCustomer && message.status !== 'RESOLVED' && (
                          <button
                            onClick={() => statusMutation.mutate({ id: message.id, status: 'RESOLVED' })}
                            className="flex h-8 items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 text-xs font-semibold text-emerald-200 border border-emerald-400/30 transition-all hover:bg-emerald-500/30"
                          >
                            <CheckCircle size={14} weight="bold" /> Mark resolved
                          </button>
                        )}
                        {perms.canEditCustomer && message.status === 'RESOLVED' && (
                          <button
                            onClick={() => statusMutation.mutate({ id: message.id, status: 'NEW' })}
                            className="flex h-8 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-xs font-semibold text-white/60 transition-all hover:bg-white/10"
                          >
                            Reopen
                          </button>
                        )}
                        {perms.canDeleteCustomer && (
                          <button
                            onClick={() => {
                              if (window.confirm('Delete this message?')) {
                                deleteMutation.mutate(message.id);
                              }
                            }}
                            className="ml-auto flex h-8 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-xs font-semibold text-white/40 transition-all hover:border-rose-400/30 hover:bg-rose-500/10 hover:text-rose-300"
                          >
                            <Trash size={14} weight="bold" /> Delete
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

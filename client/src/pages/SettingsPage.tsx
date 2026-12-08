import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import {
  Gear, Sparkle, CheckCircle, WarningCircle, Eye, EyeSlash,
  ArrowSquareOut, Key, Trash, FloppyDisk, PlugsConnected,
} from '@phosphor-icons/react';
import RoleGuard from '@/components/RoleGuard';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';

interface AiSettings {
  configured: boolean;
  source: 'database' | 'environment' | 'none';
  model: string;
  keyPreview: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
  models: { id: string; label: string }[];
}

const SOURCE_LABEL: Record<AiSettings['source'], string> = {
  database: 'Saved in the database',
  environment: 'From the GEMINI_API_KEY environment variable',
  none: 'Not configured yet',
};

export default function SettingsPage() {
  const { canManageSettings } = usePermissions();
  const queryClient = useQueryClient();

  const [keyInput, setKeyInput] = useState('');
  const [model, setModel] = useState('');
  const [reveal, setReveal] = useState(false);

  const settingsQuery = useQuery({
    queryKey: ['ai-settings'],
    queryFn: () => api.get('/settings/ai').then((response) => response.data as AiSettings),
    enabled: canManageSettings,
  });

  const settings = settingsQuery.data;

  useEffect(() => {
    if (settings?.model) setModel(settings.model);
  }, [settings?.model]);

  const saveMutation = useMutation({
    mutationFn: () =>
      api
        .put('/settings/ai', {
          apiKey: keyInput.trim() || undefined,
          model: model || undefined,
        })
        .then((response) => response.data as AiSettings),
    onSuccess: (data) => {
      queryClient.setQueryData(['ai-settings'], data);
      setKeyInput('');
      setReveal(false);
      toast({ title: 'AI settings saved', description: 'The assistants are ready to use.' });
    },
    onError: (error: any) => {
      toast({
        title: 'Could not save',
        description: error.response?.data?.message || 'Check the key and try again.',
        variant: 'destructive',
      });
    },
  });

  const testMutation = useMutation({
    mutationFn: () =>
      api
        .post('/settings/ai/test', {
          apiKey: keyInput.trim() || undefined,
          model: model || undefined,
        })
        .then((response) => response.data as { ok: boolean; model: string; fallbackFrom: string | null }),
    onSuccess: (data) => {
      toast({
        title: 'Connection successful',
        description: data.fallbackFrom
          ? `${data.fallbackFrom} is no longer supported by this key. ${data.model} worked instead — save to use it.`
          : `${data.model} responded correctly.`,
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Connection failed',
        description: error.response?.data?.message || 'Gemini did not accept this key.',
        variant: 'destructive',
      });
    },
  });

  const clearMutation = useMutation({
    mutationFn: () => api.delete('/settings/ai').then((response) => response.data as AiSettings),
    onSuccess: (data) => {
      queryClient.setQueryData(['ai-settings'], data);
      setKeyInput('');
      toast({ title: 'Stored key removed', description: 'Falling back to the environment variable.' });
    },
    onError: (error: any) => {
      toast({
        title: 'Could not remove key',
        description: error.response?.data?.message || 'Try again.',
        variant: 'destructive',
      });
    },
  });

  const busy = saveMutation.isPending || testMutation.isPending || clearMutation.isPending;
  const configured = Boolean(settings?.configured);

  const modelOptions = settings?.models ?? [];
  const hasCustomModel = Boolean(model) && !modelOptions.some((option) => option.id === model);

  return (
    <RoleGuard allowed={canManageSettings} message="Your role does not include settings access.">
      <div className="space-y-6 max-w-3xl">

        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="bg-violet-500/20 rounded-xl p-2.5">
            <Gear className="h-5 w-5 text-violet-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">Settings</h1>
            <p className="text-xs text-white/50 mt-0.5">Configure how the platform behaves</p>
          </div>
        </div>

        {/* AI assistant configuration */}
        <div className="glass rounded-2xl p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
            <div className="flex items-center gap-3">
              <div className="bg-emerald-500/20 rounded-xl p-2">
                <Sparkle className="h-4 w-4 text-emerald-400" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white/85">AI Assistant</h2>
                <p className="text-[11px] text-white/40 mt-0.5">
                  Powers the staff assistants and the customer chatbot
                </p>
              </div>
            </div>

            <span
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider',
                configured
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/15 text-amber-300'
              )}
            >
              {configured ? <CheckCircle className="h-3 w-3" /> : <WarningCircle className="h-3 w-3" />}
              {configured ? 'Connected' : 'Not configured'}
            </span>
          </div>

          {settingsQuery.isLoading ? (
            <div className="h-40 animate-pulse rounded-xl bg-white/5" />
          ) : settingsQuery.isError ? (
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-xs text-rose-200">
              Could not load AI settings. Make sure the latest database migration has been applied.
            </div>
          ) : (
            <div className="space-y-5">

              {/* API key */}
              <div>
                <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-white/40 mb-2">
                  <Key className="h-3.5 w-3.5" />
                  Gemini API key
                </label>
                <div className="relative">
                  <input
                    type={reveal ? 'text' : 'password'}
                    value={keyInput}
                    onChange={(event) => setKeyInput(event.target.value)}
                    placeholder={settings?.keyPreview ? `Current key ${settings.keyPreview}` : 'AIza…'}
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full h-11 rounded-xl border border-white/10 bg-white/5 pl-3 pr-11 text-sm text-white placeholder:text-white/25 outline-none focus:border-violet-400/50 focus:bg-white/10 transition-colors font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setReveal((value) => !value)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-white/40 hover:text-white hover:bg-white/10 transition-colors"
                    aria-label={reveal ? 'Hide key' : 'Show key'}
                  >
                    {reveal ? <EyeSlash className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-white/35">
                  {settings?.keyPreview
                    ? 'Leave blank to keep the current key. '
                    : 'Paste a key from Google AI Studio. '}
                  Stored encrypted and never shown again.
                </p>
              </div>

              {/* Model */}
              <div>
                <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-white/40 mb-2">
                  <PlugsConnected className="h-3.5 w-3.5" />
                  Model
                </label>
                <select
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  className="w-full h-11 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white outline-none focus:border-violet-400/50 focus:bg-white/10 transition-colors"
                >
                  {hasCustomModel && <option value={model}>{model}</option>}
                  {modelOptions.map((option) => (
                    <option key={option.id} value={option.id} className="bg-slate-900">
                      {option.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] text-white/35">
                  Only models with a Google AI free tier are listed. If an older saved model was
                  retired, the first supported free model is selected automatically.
                </p>
              </div>

              {/* Status details */}
              <div className="grid gap-2 rounded-xl border border-white/5 bg-white/[0.03] p-3 text-[11px] sm:grid-cols-2">
                <div>
                  <p className="text-white/30 uppercase tracking-widest text-[9px] font-bold mb-0.5">Source</p>
                  <p className="text-white/60">{SOURCE_LABEL[settings?.source ?? 'none']}</p>
                </div>
                <div>
                  <p className="text-white/30 uppercase tracking-widest text-[9px] font-bold mb-0.5">Last updated</p>
                  <p className="text-white/60">
                    {settings?.updatedAt
                      ? `${new Date(settings.updatedAt).toLocaleString()}${settings.updatedBy ? ` · ${settings.updatedBy}` : ''}`
                      : 'Never'}
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => saveMutation.mutate()}
                  disabled={busy || (!keyInput.trim() && model === settings?.model)}
                  className="btn-glow flex items-center gap-2 px-4 h-9 text-white text-sm font-semibold rounded-xl transition-all disabled:opacity-40"
                >
                  {saveMutation.isPending ? (
                    <><div className="h-4 w-4 rounded-full border-2 border-white/25 border-t-white animate-spin" /> Saving…</>
                  ) : (
                    <><FloppyDisk className="h-4 w-4" /> Save changes</>
                  )}
                </button>

                <button
                  onClick={() => testMutation.mutate()}
                  disabled={busy || (!keyInput.trim() && !settings?.configured)}
                  className="flex items-center gap-2 px-4 h-9 rounded-xl border border-white/10 glass text-sm font-semibold text-white/70 hover:text-white hover:bg-white/10 transition-all disabled:opacity-40"
                >
                  {testMutation.isPending ? (
                    <><div className="h-4 w-4 rounded-full border-2 border-white/20 border-t-white animate-spin" /> Testing…</>
                  ) : (
                    <><PlugsConnected className="h-4 w-4" /> Test connection</>
                  )}
                </button>

                {settings?.source === 'database' && (
                  <button
                    onClick={() => clearMutation.mutate()}
                    disabled={busy}
                    className="flex items-center gap-2 px-3 h-9 rounded-xl border border-rose-500/20 bg-rose-500/10 text-sm font-semibold text-rose-300 hover:bg-rose-500/20 transition-all disabled:opacity-40"
                  >
                    <Trash className="h-4 w-4" /> Remove stored key
                  </button>
                )}

                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="ml-auto flex items-center gap-1.5 text-[11px] font-semibold text-violet-300/80 hover:text-violet-200 transition-colors"
                >
                  Get a key
                  <ArrowSquareOut className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          )}
        </div>

      </div>
    </RoleGuard>
  );
}

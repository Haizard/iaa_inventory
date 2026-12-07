import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Lock } from '@phosphor-icons/react';
import midrockLogo from '@/assets/midrock-logo.jpg';
import api from '@/lib/api';

export default function CustomerResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (password.length < 6) {
      setError('Use at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await api.post('/customer-auth/reset-password', { token, password });
      setDone(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'This reset link is invalid or has expired.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="relative w-full max-w-md">
        <div className="glass-heavy rounded-3xl overflow-hidden border-white/10">
          <div style={{ background: 'linear-gradient(90deg,#10b981,#3b82f6,#8b5cf6)', height: '3px' }} />
          <div className="px-8 pt-8 pb-8">
            <div className="flex flex-col items-center mb-6">
              <img src={midrockLogo} alt="Midrock Hardware" className="w-16 h-16 rounded-2xl mb-3 shadow-lg object-cover border-2 border-emerald-500/30" />
              <h1 className="text-xl font-bold text-white">Choose a new password</h1>
              <p className="text-xs text-white/45 mt-1">Midrock Hardware · Customer portal</p>
            </div>

            {!token && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                This page needs a reset link. Request one from the customer sign-in screen.
              </div>
            )}

            {done ? (
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-4 text-sm text-emerald-100">
                <p className="font-semibold text-emerald-200">Password updated.</p>
                <Link to="/portal/login" className="mt-3 inline-block text-xs font-semibold text-emerald-200 underline">
                  Sign in with the new password
                </Link>
              </div>
            ) : (
              token && (
                <form onSubmit={submit} className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">New password</label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
                      <input
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        autoComplete="new-password"
                        className="input-glass h-10 w-full rounded-xl pl-9 pr-3 text-sm"
                        placeholder="At least 6 characters"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Confirm password</label>
                    <input
                      type="password"
                      value={confirm}
                      onChange={(event) => setConfirm(event.target.value)}
                      autoComplete="new-password"
                      className="input-glass h-10 w-full rounded-xl px-3 text-sm"
                      placeholder="Repeat the password"
                    />
                  </div>
                  {error && <p className="text-xs text-rose-400">{error}</p>}
                  <button
                    type="submit"
                    disabled={loading}
                    className="btn-glow w-full h-11 rounded-xl text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {loading ? 'Saving…' : 'Save password'}
                  </button>
                </form>
              )
            )}

            <Link to="/portal/login" className="mt-5 block text-center text-xs text-white/35 hover:text-white/70">
              ← Back to sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

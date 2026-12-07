import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock, EnvelopeSimple } from '@phosphor-icons/react';
import midrockLogo from '@/assets/midrock-logo.jpg';
import { useCustomerAuthStore } from '@/store/customer-auth.store';
import { toast } from '@/hooks/use-toast';
import customerApi from '@/lib/customer-api';

const schema = z.object({
  email: z.string().email('Invalid email'),
  password: z.string().min(1, 'Password required'),
});
type FormData = z.infer<typeof schema>;

export default function CustomerLoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Checkout sends visitors here and expects them back afterwards.
  const nextParam = searchParams.get('next');
  const next = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/portal';
  const setAuth = useCustomerAuthStore((s) => s.setAuth);
  const [loading, setLoading] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  const requestReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setForgotLoading(true);
    try {
      await customerApi.post('/customer-auth/forgot-password', { email: forgotEmail });
      setForgotSent(true);
    } catch (err: any) {
      toast({
        title: err.response?.data?.message || 'Could not send the reset link',
        variant: 'destructive',
      });
    } finally {
      setForgotLoading(false);
    }
  };

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      const res = await customerApi.post('/customer-auth/login', data);
      setAuth(res.data.customer, res.data.token);
      navigate(next);
    } catch (err: any) {
      toast({
        title: 'Customer login failed',
        description: err.response?.data?.message || 'Invalid credentials',
        variant: 'destructive',
      });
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
            <div className="flex flex-col items-center mb-8">
              <img src={midrockLogo} alt="Midrock Hardware" className="w-20 h-20 rounded-2xl mb-4 shadow-lg object-cover border-2 border-emerald-500/30" />
              <h1 className="text-2xl font-bold text-white">Customer Portal</h1>
              <p className="text-sm text-white/50 mt-1">View your invoices and payment reminders</p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-white/60 mb-1.5 block">Email Address</label>
                <div className="relative">
                  <EnvelopeSimple className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
                  <input type="email" placeholder="you@example.com" {...register('email')} className="input-glass h-10 w-full rounded-xl pl-9 pr-3 text-sm" />
                </div>
                {errors.email && <p className="text-xs text-rose-400 mt-1">{errors.email.message}</p>}
              </div>
              <div>
                <label className="text-xs font-medium text-white/60 mb-1.5 block">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
                  <input type="password" placeholder="••••••••" {...register('password')} className="input-glass h-10 w-full rounded-xl pl-9 pr-3 text-sm" />
                </div>
                {errors.password && <p className="text-xs text-rose-400 mt-1">{errors.password.message}</p>}
              </div>
              <button type="submit" disabled={loading} className="btn-glow w-full h-11 rounded-xl text-white font-semibold mt-2 flex items-center justify-center gap-2 disabled:opacity-60">
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <div className="mt-4 text-center">
              {forgotSent ? (
                <p className="text-xs leading-relaxed text-emerald-200/80">
                  If {forgotEmail} has an account, a reset link is on its way.
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => setForgotOpen((value) => !value)}
                  className="text-xs text-white/40 transition-colors hover:text-white/80"
                >
                  Forgot password?
                </button>
              )}
            </div>

            {forgotOpen && !forgotSent && (
              <form onSubmit={requestReset} className="mt-3 space-y-2">
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(event) => setForgotEmail(event.target.value)}
                  placeholder="Your account email"
                  className="input-glass h-10 w-full rounded-xl px-3 text-sm"
                />
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="h-9 w-full rounded-xl border border-white/12 bg-white/5 text-xs font-semibold text-white/75 transition-all hover:bg-white/10 disabled:opacity-50"
                >
                  {forgotLoading ? 'Sending…' : 'Email me a reset link'}
                </button>
              </form>
            )}

            <p className="text-center text-xs text-white/30 mt-5">
              No account yet?{' '}
              <Link to="/portal/register" className="text-emerald-400 hover:text-emerald-300">Register here</Link>
            </p>
            <Link to="/" className="mt-4 block text-center text-xs text-white/35 transition-colors hover:text-white/70">
              ← Back to store
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

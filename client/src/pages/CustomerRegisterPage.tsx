import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { EnvelopeSimple, Lock, User } from '@phosphor-icons/react';
import midrockLogo from '@/assets/midrock-logo.jpg';
import { toast } from '@/hooks/use-toast';
import customerApi from '@/lib/customer-api';

const schema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Invalid email'),
  phone: z.string().optional(),
  address: z.string().optional(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});
type FormData = z.infer<typeof schema>;

export default function CustomerRegisterPage() {
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      await customerApi.post('/customer-auth/register', data);
      setSubmitted(true);
      toast({ title: 'Registration received', description: 'Please wait for staff approval before signing in.' });
    } catch (err: any) {
      toast({
        title: 'Registration failed',
        description: err.response?.data?.message || 'Please try again',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="relative w-full max-w-lg">
        <div className="glass-heavy rounded-3xl overflow-hidden border-white/10">
          <div style={{ background: 'linear-gradient(90deg,#10b981,#3b82f6,#8b5cf6)', height: '3px' }} />
          <div className="px-8 pt-8 pb-8">
            <div className="flex flex-col items-center mb-8">
              <img src={midrockLogo} alt="Midrock Hardware" className="w-20 h-20 rounded-2xl mb-4 shadow-lg object-cover border-2 border-emerald-500/30" />
              <h1 className="text-2xl font-bold text-white">Create Customer Account</h1>
              <p className="text-sm text-white/50 mt-1">Access invoices and payment reminders</p>
            </div>

            {submitted ? (
              <div className="text-center space-y-4">
                <p className="text-sm text-white/70 rounded-xl px-4 py-3" style={{ background: 'rgba(16,185,129,0.1)' }}>
                  Thank you. Your registration has been received. Staff must approve your account before you can sign in.
                </p>
                <Link to="/portal/login" className="btn-glow inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm font-semibold text-white">
                  Back to sign in
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div>
                  <label className="text-xs font-medium text-white/60 mb-1.5 block">Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
                    <input placeholder="Your name" {...register('name')} className="input-glass h-10 w-full rounded-xl pl-9 pr-3 text-sm" />
                  </div>
                  {errors.name && <p className="text-xs text-rose-400 mt-1">{errors.name.message}</p>}
                </div>
                <div>
                  <label className="text-xs font-medium text-white/60 mb-1.5 block">Email Address</label>
                  <div className="relative">
                    <EnvelopeSimple className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
                    <input type="email" placeholder="you@example.com" {...register('email')} className="input-glass h-10 w-full rounded-xl pl-9 pr-3 text-sm" />
                  </div>
                  {errors.email && <p className="text-xs text-rose-400 mt-1">{errors.email.message}</p>}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Phone (optional)</label>
                    <input placeholder="+255..." {...register('phone')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Address (optional)</label>
                    <input placeholder="City" {...register('address')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-white/60 mb-1.5 block">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
                    <input type="password" placeholder="At least 6 characters" {...register('password')} className="input-glass h-10 w-full rounded-xl pl-9 pr-3 text-sm" />
                  </div>
                  {errors.password && <p className="text-xs text-rose-400 mt-1">{errors.password.message}</p>}
                </div>
                <button type="submit" disabled={loading} className="btn-glow w-full h-11 rounded-xl text-white font-semibold mt-2 disabled:opacity-60">
                  {loading ? 'Submitting...' : 'Register'}
                </button>
              </form>
            )}

            <Link to="/portal/login" className="mt-5 block text-center text-xs text-white/35 hover:text-white/70">
              Already registered? Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

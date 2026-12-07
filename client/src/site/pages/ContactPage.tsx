import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  Clock,
  EnvelopeSimple,
  MapPin,
  PaperPlaneTilt,
  Phone,
  WhatsappLogo,
} from '@phosphor-icons/react';
import api from '@/lib/api';

const SALES_EMAIL = 'sales@midrockhardware.co.tz';

const CONTACT_CARDS = [
  {
    icon: Phone,
    label: 'Sales counter',
    value: '+255 712 000 000',
    href: 'tel:+255712000000',
    note: 'Mon – Sat, 7:30am – 6:00pm',
  },
  {
    icon: EnvelopeSimple,
    label: 'Email',
    value: SALES_EMAIL,
    href: `mailto:${SALES_EMAIL}`,
    note: 'Quotes answered within one business day',
  },
  {
    icon: MapPin,
    label: 'Yard & warehouse',
    value: 'Njiro Road, Arusha',
    href: 'https://maps.google.com/?q=Njiro+Road+Arusha+Tanzania',
    note: 'Tanzania · loading bay at the rear',
  },
  {
    icon: Clock,
    label: 'Opening hours',
    value: 'Mon – Sat · 7:30 – 18:00',
    href: undefined,
    note: 'Closed Sundays and public holidays',
  },
];

export default function ContactPage() {
  const [searchParams] = useSearchParams();
  const product = searchParams.get('product') ?? '';

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    message: product ? `I'd like a quote for ${product}.` : '',
  });
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const subject = product ? `Quote request — ${product}` : 'Website enquiry';
    const body = [
      form.company ? `Company: ${form.company}` : '',
      form.message,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      await api.post('/public/contact', {
        name: form.name,
        email: form.email,
        phone: form.phone || undefined,
        subject,
        message: body,
      });
      setSent(true);
      setForm({ name: '', email: '', phone: '', company: '', message: '' });
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          'We could not send your message. Please call +255 712 000 000.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const update = (key: keyof typeof form) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  return (
    <div>
      <section className="relative overflow-hidden border-b border-white/8">
        <div className="site-grid-bg pointer-events-none absolute inset-0" />
        <div className="site-container relative py-16 sm:py-20">
          <p className="site-eyebrow">Contact</p>
          <h1 className="site-title mt-3 max-w-3xl text-4xl sm:text-5xl">
            Tell us what the project needs.
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-white/50 sm:text-base">
            Send a bill of quantities, a product list or just a question. Our sales team will
            confirm availability, pricing and delivery.
          </p>
        </div>
      </section>

      <section className="site-container py-14">
        <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          {/* Form */}
          <div className="site-card p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand/30 bg-brand/12 text-brand-light">
                <PaperPlaneTilt size={19} weight="bold" />
              </span>
              <div>
                <h2 className="text-base font-bold text-white">Request a quote</h2>
                <p className="text-xs text-white/40">
                  {product ? `About: ${product}` : 'We reply within one business day'}
                </p>
              </div>
            </div>

            {sent ? (
              <div className="mt-6 rounded-2xl border border-emerald-400/25 bg-emerald-400/10 p-5">
                <p className="text-sm font-semibold text-emerald-200">
                  Thank you — your message is with our team.
                </p>
                <p className="mt-2 text-xs leading-relaxed text-emerald-100/70">
                  We usually reply within one business day. If it is urgent, call{' '}
                  <a href="tel:+255712000000" className="font-semibold underline">
                    +255 712 000 000
                  </a>{' '}
                  or email{' '}
                  <a href={`mailto:${SALES_EMAIL}`} className="font-semibold underline">
                    {SALES_EMAIL}
                  </a>
                  .
                </p>
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="mt-4 text-xs font-semibold text-emerald-200 underline"
                >
                  Send another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-[11px] font-medium text-white/55">
                      Full name *
                    </span>
                    <input
                      required
                      value={form.name}
                      onChange={update('name')}
                      className="input-glass h-10 w-full rounded-xl px-3 text-sm"
                      placeholder="Your name"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-[11px] font-medium text-white/55">
                      Email *
                    </span>
                    <input
                      required
                      type="email"
                      value={form.email}
                      onChange={update('email')}
                      className="input-glass h-10 w-full rounded-xl px-3 text-sm"
                      placeholder="you@company.co.tz"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-[11px] font-medium text-white/55">
                      Phone
                    </span>
                    <input
                      value={form.phone}
                      onChange={update('phone')}
                      className="input-glass h-10 w-full rounded-xl px-3 text-sm"
                      placeholder="+255 …"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-[11px] font-medium text-white/55">
                      Company
                    </span>
                    <input
                      value={form.company}
                      onChange={update('company')}
                      className="input-glass h-10 w-full rounded-xl px-3 text-sm"
                      placeholder="Optional"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1.5 block text-[11px] font-medium text-white/55">
                    What do you need? *
                  </span>
                  <textarea
                    required
                    value={form.message}
                    onChange={update('message')}
                    rows={6}
                    className="input-glass w-full resize-none rounded-xl px-3 py-2.5 text-sm"
                    placeholder="Products, quantities, site location and preferred delivery date…"
                  />
                </label>

                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200"
                  >
                    {error}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-brand inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {submitting ? 'Sending…' : 'Send request'} <ArrowUpRight size={15} weight="bold" />
                  </button>
                  <a
                    href={`https://wa.me/255712000000?text=${encodeURIComponent(
                      form.message || 'Hello Midrock Hardware, I would like a quote.'
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-ghost-site inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white/80"
                  >
                    <WhatsappLogo size={16} weight="bold" /> WhatsApp
                  </a>
                </div>

                <p className="text-[11px] leading-relaxed text-white/30">
                  This form opens a pre-filled email in your mail app. No data is stored on this
                  website.
                </p>
              </form>
            )}
          </div>

          {/* Details */}
          <div className="space-y-3">
            {CONTACT_CARDS.map((card) => {
              const content = (
                <>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-brand-light">
                    <card.icon size={18} weight="bold" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/30">
                      {card.label}
                    </p>
                    <p className="mt-1 truncate text-sm font-semibold text-white/85">{card.value}</p>
                    <p className="mt-0.5 text-[11px] text-white/35">{card.note}</p>
                  </div>
                  {card.href && <ArrowUpRight size={16} className="ml-auto shrink-0 text-white/25" />}
                </>
              );

              return card.href ? (
                <a
                  key={card.label}
                  href={card.href}
                  target={card.href.startsWith('http') ? '_blank' : undefined}
                  rel={card.href.startsWith('http') ? 'noreferrer' : undefined}
                  className="site-card site-card-hover flex items-center gap-4 p-5"
                >
                  {content}
                </a>
              ) : (
                <div key={card.label} className="site-card flex items-center gap-4 p-5">
                  {content}
                </div>
              );
            })}

            <div className="site-card relative overflow-hidden p-5">
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(rgba(255,255,255,0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.4) 1px, transparent 1px)',
                  backgroundSize: '28px 28px',
                  maskImage: 'radial-gradient(ellipse 80% 80% at 50% 50%, black, transparent)',
                  WebkitMaskImage: 'radial-gradient(ellipse 80% 80% at 50% 50%, black, transparent)',
                }}
              />
              <div className="relative flex h-32 items-center justify-center">
                <span className="flex flex-col items-center">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-brand/40 bg-brand/25 text-white shadow-lg shadow-brand/40">
                    <MapPin size={19} weight="fill" />
                  </span>
                  <span className="mt-2 text-xs font-semibold text-white/70">Midrock Hardware</span>
                  <span className="text-[10px] text-white/35">Njiro Road · Arusha</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

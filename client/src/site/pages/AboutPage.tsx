import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Buildings,
  Handshake,
  ShieldCheck,
  Truck,
  Users,
} from '@phosphor-icons/react';
import HeroScene from '@/site/components/HeroScene';
import logo from '@/assets/midrock-logo.jpg';

const VALUES = [
  {
    icon: ShieldCheck,
    title: 'Reliability',
    body: 'If we quote it, we stock it. Availability shown on this site comes straight from the warehouse ledger.',
  },
  {
    icon: Handshake,
    title: 'Fair pricing',
    body: 'Transparent shelf prices with contractor rates for repeat trade customers and project-scale orders.',
  },
  {
    icon: Truck,
    title: 'Delivery that keeps up',
    body: 'Same-day dispatch within Arusha for stocked items, with scheduled drops for larger project orders.',
  },
  {
    icon: Users,
    title: 'People who know the trade',
    body: 'Our counter team works with contractors every day and can advise on quantities, grades and substitutes.',
  },
];

const MILESTONES = [
  {
    year: '2016',
    title: 'One yard, one counter',
    body: 'Midrock Hardware opens in Arusha supplying cement, steel and basic site consumables to local builders.',
  },
  {
    year: '2019',
    title: 'Warehouse expansion',
    body: 'A second bay adds plumbing, electrical and paint ranges, alongside a dedicated bulk materials yard.',
  },
  {
    year: '2022',
    title: 'Trade accounts',
    body: 'Contractor accounts launch with credit terms, consolidated invoicing and priority allocation on scarce stock.',
  },
  {
    year: 'Today',
    title: 'Inventory, online',
    body: 'Our storefront is connected to the warehouse system, so customers see real stock and pricing before they call.',
  },
];

export default function AboutPage() {
  return (
    <div>
      <section className="relative overflow-hidden border-b border-white/8">
        <div className="site-grid-bg pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/2 [mask-image:linear-gradient(to_right,transparent,black_22%)] lg:block">
          <HeroScene variant="panel" className="opacity-55" />
        </div>
        <div className="site-container relative py-16 sm:py-24">
          <p className="site-eyebrow">About Midrock</p>
          <h1 className="site-title mt-4 max-w-3xl text-4xl sm:text-5xl lg:text-6xl">
            A hardware business built around the building site.
          </h1>
          <p className="mt-6 max-w-2xl text-sm leading-relaxed text-white/55 sm:text-base">
            Midrock Hardware supplies construction materials, tools and site essentials from
            our base in Arusha. We work with contractors, developers, institutions and
            households — and we keep the same promise to all of them: the stock you see is
            the stock you get.
          </p>

          <div className="mt-10 flex flex-wrap items-center gap-4">
            <Link
              to="/products"
              className="btn-brand inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white"
            >
              Browse the catalogue <ArrowRight size={16} weight="bold" />
            </Link>
            <Link
              to="/contact"
              className="btn-ghost-site inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white/85"
            >
              Visit the yard <ArrowUpRight size={16} weight="bold" />
            </Link>
          </div>
        </div>
      </section>

      <section className="site-container py-20">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div className="site-card flex flex-col items-center justify-center p-10 text-center">
            <span className="h-20 w-20 overflow-hidden rounded-2xl border border-white/12 shadow-2xl shadow-blue-900/50">
              <img src={logo} alt="Midrock Hardware" className="h-full w-full object-cover" />
            </span>
            <p className="mt-5 text-lg font-extrabold tracking-tight text-white">Midrock Hardware</p>
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-white/35">
              Supply &amp; Distribution
            </p>
            <div className="brand-rule my-6 w-full" />
            <p className="text-sm leading-relaxed text-white/45">
              Arusha, Tanzania
              <br />
              Established 2016
            </p>
          </div>

          <div>
            <p className="site-eyebrow">Our approach</p>
            <h2 className="site-title mt-3 text-3xl sm:text-4xl">
              Stock discipline is the whole business.
            </h2>
            <div className="mt-5 space-y-4 text-sm leading-relaxed text-white/50 sm:text-base">
              <p>
                Hardware supply breaks down in the gap between what a shop says it has and
                what is actually on the yard. We built Midrock around closing that gap:
                receiving, counting and reconciling stock continuously, then publishing the
                result.
              </p>
              <p>
                That means our catalogue is not a static brochure. Products appear with live
                availability, current pricing and the unit they are sold in — bag, length,
                roll, tonne or piece. When something runs low, it says so.
              </p>
              <p>
                For trade customers, the same discipline extends to credit terms, delivery
                scheduling and consolidated invoicing across multiple sites.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-3">
              {[
                { label: 'Product lines', value: '20+' },
                { label: 'Categories', value: '6' },
                { label: 'Years trading', value: '9' },
                { label: 'Delivery', value: 'Regional' },
              ].map((stat) => (
                <div key={stat.label} className="site-card p-4">
                  <p className="text-xl font-extrabold tracking-tight text-white">{stat.value}</p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/30">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-white/8 bg-white/[0.015] py-20">
        <div className="site-container">
          <p className="site-eyebrow">What we stand for</p>
          <h2 className="site-title mt-3 text-3xl sm:text-4xl">Values that survive a busy site.</h2>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {VALUES.map((value) => (
              <div key={value.title} className="site-card p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-brand/30 bg-brand/12 text-brand-light">
                  <value.icon size={19} weight="bold" />
                </span>
                <h3 className="mt-4 text-sm font-semibold text-white">{value.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-white/45">{value.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="site-container py-20">
        <div className="max-w-2xl">
          <p className="site-eyebrow">Our story</p>
          <h2 className="site-title mt-3 text-3xl sm:text-4xl">From a single counter to a connected warehouse.</h2>
        </div>

        <ol className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {MILESTONES.map((milestone, index) => (
            <li key={milestone.year} className="site-card relative p-6">
              <span className="absolute right-5 top-5 text-[10px] font-bold uppercase tracking-[0.18em] text-white/20">
                0{index + 1}
              </span>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-light">
                {milestone.year}
              </p>
              <h3 className="mt-3 text-sm font-semibold text-white">{milestone.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-white/45">{milestone.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="site-container pb-8">
        <div className="site-card flex flex-col items-start justify-between gap-6 p-8 sm:flex-row sm:items-center sm:p-10">
          <div className="flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-brand-light">
              <Buildings size={21} weight="bold" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-white">Come and see the yard.</h2>
              <p className="mt-1 text-sm text-white/50">
                Njiro Road, Arusha · Monday to Saturday, 7:30am – 6:00pm
              </p>
            </div>
          </div>
          <Link
            to="/contact"
            className="btn-brand inline-flex shrink-0 items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white"
          >
            Get directions <ArrowUpRight size={16} weight="bold" />
          </Link>
        </div>
      </section>
    </div>
  );
}

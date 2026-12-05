import { Link } from 'react-router-dom';
import { ArrowRight, Barcode, Check, Phone, Receipt, Storefront } from '@phosphor-icons/react';
import AssistantPanel from '@/site/components/AssistantPanel';

export default function AiShopPage() {
  return (
    <div className="site-container py-10 md:py-14">
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <AssistantPanel className="h-[calc(100vh-11rem)] min-h-[520px]" />

        {/* Side help */}
        <aside className="space-y-3">
          <div className="rounded-2xl border border-white/10 bg-white/4 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/35">What I can do</p>
            <ul className="mt-3 space-y-2.5 text-xs text-white/60">
              {[
                'Recommend materials for your project',
                'Quote live prices and check stock',
                'Suggest alternatives when out of stock',
                'Prepare a contractor order for a quote',
              ].map((item) => (
                <li key={item} className="flex gap-2">
                  <Check size={14} weight="bold" className="mt-0.5 shrink-0 text-emerald-400" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/4 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/35">Prefer doing it yourself?</p>
            <div className="mt-3 space-y-2">
              <Link to="/products" className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-white/70 hover:bg-white/5 hover:text-white">
                <Storefront size={15} className="text-emerald-300" /> Browse the catalogue <ArrowRight size={13} className="ml-auto" />
              </Link>
              <Link to="/scan" className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-white/70 hover:bg-white/5 hover:text-white">
                <Barcode size={15} className="text-emerald-300" /> Scan a barcode <ArrowRight size={13} className="ml-auto" />
              </Link>
              <Link to="/portal/login" className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-white/70 hover:bg-white/5 hover:text-white">
                <Receipt size={15} className="text-emerald-300" /> Customer portal <ArrowRight size={13} className="ml-auto" />
              </Link>
              <Link to="/contact" className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-white/70 hover:bg-white/5 hover:text-white">
                <Phone size={15} className="text-emerald-300" /> Request a quote <ArrowRight size={13} className="ml-auto" />
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/8 p-4">
            <p className="text-sm font-semibold text-white">Talk to a person</p>
            <p className="mt-1 text-xs text-white/50">Njiro Road, Arusha · Mon–Sat</p>
            <a href="tel:+255712000000" className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-2.5 text-sm font-semibold text-white hover:bg-emerald-400">
              <Phone size={15} weight="bold" /> +255 712 000 000
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}

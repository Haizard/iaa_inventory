import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { List, X, ArrowUpRight, MapPin, Phone, EnvelopeSimple, SignIn, Receipt, Sparkle, ShoppingBag } from '@phosphor-icons/react';
import logo from '@/assets/midrock-logo.jpg';
import AssistantWidget from '@/site/components/AssistantWidget';
import CartDrawer from '@/site/components/CartDrawer';
import { cartCount, useCartStore } from '@/site/lib/cart';

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/products', label: 'Products', end: false },
  { to: '/about', label: 'About', end: false },
  { to: '/contact', label: 'Contact', end: false },
];

export default function SiteLayout() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const location = useLocation();
  const lines = useCartStore((state) => state.lines);
  const setCartOpen = useCartStore((state) => state.setOpen);
  const count = cartCount(lines);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <header
        className={`sticky top-0 z-40 transition-all duration-300 ${
          scrolled
            ? 'border-b border-white/8 bg-[#05080f]/85 backdrop-blur-xl'
            : 'border-b border-transparent bg-transparent'
        }`}
      >
        <div className="site-container flex h-16 items-center gap-3">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="h-9 w-9 overflow-hidden rounded-lg border border-white/10 shadow-lg shadow-blue-900/40">
              <img src={logo} alt="Midrock Hardware" className="h-full w-full object-cover" />
            </span>
            <span className="leading-none">
              <span className="block text-[15px] font-extrabold tracking-tight text-white">
                Midrock<span className="text-brand-light"> Hardware</span>
              </span>
              <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.24em] text-white/35">
                Supply &amp; Distribution
              </span>
            </span>
          </Link>

          <nav className="ml-8 hidden items-center gap-1 md:flex">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-white/8 text-white'
                      : 'text-white/55 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}
              className="relative flex h-10 items-center gap-2 rounded-lg border border-white/12 bg-white/5 px-3 text-sm font-medium text-white/70 transition-all hover:border-white/25 hover:bg-white/10 hover:text-white"
            >
              <ShoppingBag size={17} weight="bold" />
              <span className="hidden sm:inline">Cart</span>
              {count > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">
                  {count}
                </span>
              )}
            </button>
            <Link
              to="/portal/login"
              className="hidden items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/8 px-3.5 py-2 text-sm font-medium text-emerald-200 transition-all hover:border-emerald-400/40 hover:bg-emerald-500/15 sm:inline-flex"
            >
              <Receipt size={16} weight="bold" />
              Customer portal
            </Link>
            <Link
              to="/admin/login"
              className="hidden items-center gap-2 rounded-lg border border-white/12 bg-white/4 px-3.5 py-2 text-sm font-medium text-white/70 transition-all hover:border-white/25 hover:bg-white/8 hover:text-white sm:inline-flex"
            >
              <SignIn size={16} weight="bold" />
              Staff login
            </Link>
            <Link
              to="/contact"
              className="btn-brand hidden items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white sm:inline-flex"
            >
              Request a quote
              <ArrowUpRight size={15} weight="bold" />
            </Link>
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-label={open ? 'Close menu' : 'Open menu'}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-white/70 md:hidden"
            >
              {open ? <X size={19} weight="bold" /> : <List size={19} weight="bold" />}
            </button>
          </div>
        </div>

        {open && (
          <div className="border-t border-white/8 bg-[#05080f]/95 backdrop-blur-xl md:hidden">
            <div className="site-container flex flex-col gap-1 py-4">
              {NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isActive ? 'bg-white/8 text-white' : 'text-white/60'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAssistantOpen(true);
                    setOpen(false);
                  }}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5 text-sm font-medium text-emerald-200"
                >
                  <Sparkle size={16} weight="fill" /> Ask AI
                </button>
                <Link
                  to="/portal/login"
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/8 px-3 py-2.5 text-sm font-medium text-emerald-200"
                >
                  <Receipt size={16} weight="bold" /> Customer portal
                </Link>
                <Link
                  to="/admin/login"
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-white/12 bg-white/5 px-3 py-2.5 text-sm font-medium text-white/70"
                >
                  <SignIn size={16} weight="bold" /> Staff login
                </Link>
                <Link
                  to="/contact"
                  className="btn-brand flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-sm font-semibold text-white"
                >
                  Quote
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {location.pathname !== '/assistant' && (
        <>
          <AssistantWidget open={assistantOpen} onOpenChange={setAssistantOpen} />
          <CartDrawer />
        </>
      )}

      <footer className="mt-24 border-t border-white/8 bg-[#04060c]/70">
        <div className="site-container grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="h-10 w-10 overflow-hidden rounded-xl border border-white/10">
                <img src={logo} alt="Midrock Hardware" className="h-full w-full object-cover" />
              </span>
              <div>
                <p className="text-sm font-extrabold tracking-tight text-white">Midrock Hardware</p>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/35">
                  Supply &amp; Distribution
                </p>
              </div>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/45">
              Building materials, tools and site supplies for contractors, developers and
              households across Tanzania.
            </p>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Company</p>
            <ul className="mt-4 space-y-2.5 text-sm text-white/55">
              <li><Link to="/about" className="hover:text-white">About us</Link></li>
              <li><Link to="/products" className="hover:text-white">Catalogue</Link></li>
              <li><Link to="/contact" className="hover:text-white">Contact</Link></li>
              <li>
                <button type="button" onClick={() => setAssistantOpen(true)} className="hover:text-white">
                  Ask our AI assistant
                </button>
              </li>
              <li><Link to="/portal/login" className="hover:text-white">Customer portal</Link></li>
              <li><Link to="/admin/login" className="hover:text-white">Staff login</Link></li>
            </ul>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Catalogue</p>
            <ul className="mt-4 space-y-2.5 text-sm text-white/55">
              <li><Link to="/products?category=Building%20Materials" className="hover:text-white">Building materials</Link></li>
              <li><Link to="/products?category=Tools%20%26%20Equipment" className="hover:text-white">Tools &amp; equipment</Link></li>
              <li><Link to="/products?category=Plumbing" className="hover:text-white">Plumbing</Link></li>
              <li><Link to="/products?category=Electrical" className="hover:text-white">Electrical</Link></li>
            </ul>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Get in touch</p>
            <ul className="mt-4 space-y-3 text-sm text-white/55">
              <li className="flex items-start gap-2.5">
                <MapPin size={16} className="mt-0.5 text-brand-light" />
                <span>Njiro Road, Arusha<br />Tanzania</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone size={16} className="text-brand-light" />
                <a href="tel:+255712000000" className="hover:text-white">+255 712 000 000</a>
              </li>
              <li className="flex items-center gap-2.5">
                <EnvelopeSimple size={16} className="text-brand-light" />
                <a href="mailto:sales@midrockhardware.co.tz" className="hover:text-white">
                  sales@midrockhardware.co.tz
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/6">
          <div className="site-container flex flex-col gap-2 py-5 text-[11px] text-white/30 sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} Midrock Hardware Ltd. All rights reserved.</p>
            <p>Arusha · Dar es Salaam · Tanzania</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

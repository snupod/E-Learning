import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { ChevronDown, Menu, Moon, Sun, X } from 'lucide-react';
import { useAuthStore } from '../lib/auth-store.js';
import { useTheme } from '../lib/theme.js';
import { cn } from '../lib/utils.js';
import { Button } from './ui/inputs.js';
import { UserMenuDropdown } from './UserMenu.js';
import { useMediaUrl } from '../lib/media.js';
import { useQueryClient } from '@tanstack/react-query';
import { catalogQuery } from '../lib/catalog-query.js';
const NotificationCenter = lazy(() =>
  import('./NotificationCenter.js').then((m) => ({ default: m.NotificationCenter })),
);
import { AI_TOOLS_URL } from '../lib/constants.js';
import { openWithSso } from '../lib/sso.js';

interface HeaderProps {
  children?: ReactNode;
}

export function Header({ children }: HeaderProps) {
  const queryClient = useQueryClient();
  const prefetchCatalog = (event: React.SyntheticEvent<HTMLElement>) => {
    const link = (event.target as Element).closest('a[href="/courses"]');
    if (link) void queryClient.prefetchQuery(catalogQuery());
  };
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const avatarUrl = useMediaUrl(user?.avatarUrl);
  const { mode, toggle } = useTheme();
  const showNotifications = Boolean(user);
  const [produkOpen, setProdukOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const produkRef = useRef<HTMLDivElement>(null);

  const aiToolsBase = (import.meta.env.VITE_AI_TOOLS_URL as string | undefined) || AI_TOOLS_URL;
  const aiMedicalUrl = aiToolsBase;

  useEffect(() => {
    if (!produkOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!produkRef.current?.contains(e.target as Node)) setProdukOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProdukOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [produkOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        headerRef.current
          ?.querySelector<HTMLButtonElement>('[aria-controls="mobile-navigation"]')
          ?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!headerRef.current?.contains(e.target as Node)) setMobileOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [mobileOpen]);

  const openAiMedical = async (e: React.MouseEvent) => {
    setProdukOpen(false);
    setMobileOpen(false);
    if (!user) return; // biarkan navigasi default (tab baru) untuk tamu
    e.preventDefault();
    const ok = await openWithSso(aiMedicalUrl);
    if (!ok) window.open(aiMedicalUrl, '_blank', 'noopener');
  };

  return (
    <header
      onPointerOver={prefetchCatalog}
      onFocus={prefetchCatalog}
      ref={headerRef}
      className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--card)]/95 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-[var(--card)]/80"
    >
      <div className="flex h-16 items-center gap-2 px-4 sm:h-[72px] sm:gap-3 sm:px-10 lg:px-16 xl:px-20">
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex shrink-0 items-center gap-2 sm:gap-2.5"
        >
          <img
            src="/logo.png"
            alt="Arjuna Insight"
            className="h-9 w-9 rounded-xl object-contain sm:h-10 sm:w-10"
          />
          <span className="text-base font-extrabold leading-tight tracking-tight sm:text-xl">
            Arjuna <span className="grad-text block sm:inline">Insight</span>
          </span>
        </Link>

        <nav aria-label="Navigasi utama" className="ml-4 hidden items-center gap-1 lg:flex">
          <div className="relative" ref={produkRef}>
            <button
              type="button"
              onClick={() => setProdukOpen((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1 rounded-lg px-3.5 py-2 text-[14px] font-semibold text-[var(--fg-soft)] transition hover:bg-[var(--bg-soft)] hover:text-[var(--accent)]',
                produkOpen && 'bg-[var(--bg-soft)] text-[var(--accent)]',
              )}
              aria-haspopup="menu"
              aria-expanded={produkOpen}
            >
              Produk
              <ChevronDown className={cn('h-4 w-4 transition', produkOpen && 'rotate-180')} />
            </button>
            {produkOpen && (
              <div
                role="menu"
                className="absolute left-0 top-full z-50 mt-1 min-w-[220px] rounded-xl border border-[var(--line)] bg-[var(--card)] p-1.5 shadow-lg"
              >
                <Link
                  to="/courses"
                  role="menuitem"
                  className="block rounded-lg px-3 py-2 text-[14px] font-semibold text-[var(--fg-soft)] transition hover:bg-[var(--bg-soft)] hover:text-[var(--accent)]"
                  onClick={() => setProdukOpen(false)}
                >
                  Kursus
                </Link>
                <Link
                  to="/bootcamp"
                  role="menuitem"
                  className="block rounded-lg px-3 py-2 text-[14px] font-semibold text-[var(--fg-soft)] transition hover:bg-[var(--bg-soft)] hover:text-[var(--accent)]"
                  onClick={() => setProdukOpen(false)}
                >
                  Bootcamp
                </Link>
                <a
                  href={aiMedicalUrl}
                  target="_blank"
                  rel="noreferrer"
                  role="menuitem"
                  className="block rounded-lg px-3 py-2 text-[14px] font-semibold text-[var(--fg-soft)] transition hover:bg-[var(--bg-soft)] hover:text-[var(--accent)]"
                  onClick={(e) => void openAiMedical(e)}
                >
                  Arjuna Insight AI
                </a>
              </div>
            )}
          </div>
          <NavLink to="/artikel">Artikel</NavLink>
        </nav>

        <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-2.5">
          {children}
          {user ? (
            <>
              {showNotifications && (
                <Suspense fallback={null}>
                  <NotificationCenter />
                </Suspense>
              )}
              <UserMenuDropdown
                name={user.name}
                email={user.email}
                role={user.role}
                avatarUrl={avatarUrl}
                onPanel={
                  user.role === 'admin'
                    ? () => navigate('/admin')
                    : user.role === 'mentor'
                      ? () => navigate('/mentor')
                      : undefined
                }
                onLogout={() => {
                  navigate('/');
                  logout();
                }}
                trigger={
                  <button
                    aria-label="Menu akun"
                    className="flex items-center gap-2 rounded-full outline-none transition focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={user.name}
                        className="h-9 w-9 rounded-full border-2 border-[var(--line-strong)] object-cover"
                      />
                    ) : (
                      <span className="grid h-9 w-9 place-items-center rounded-full bg-[var(--chip)] font-mono text-xs font-bold text-[var(--accent)]">
                        {user.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <span className="hidden max-w-40 truncate text-sm font-semibold sm:block">
                      {user.name.split(' ')[0]}
                    </span>
                  </button>
                }
              />
            </>
          ) : (
            <div className="hidden items-center gap-2.5 sm:flex">
              <Button variant="outline" size="sm" onClick={() => navigate('/login')}>
                Masuk
              </Button>
              <Button size="sm" onClick={() => navigate('/register')}>
                Daftar
              </Button>
              <button
                type="button"
                onClick={toggle}
                aria-label={mode === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                title={mode === 'dark' ? 'Mode terang' : 'Mode gelap'}
                className="grid h-9 w-9 place-items-center rounded-full text-[var(--fg-soft)] transition hover:bg-[var(--bg-soft)] hover:text-[var(--fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {mode === 'dark' ? (
                  <Sun className="h-[18px] w-[18px]" />
                ) : (
                  <Moon className="h-[18px] w-[18px]" />
                )}
              </button>
            </div>
          )}
          <button
            type="button"
            aria-label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMobileOpen((open) => !open)}
            className="grid size-11 shrink-0 place-items-center rounded-lg text-[var(--fg)] hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] lg:hidden"
          >
            {mobileOpen ? (
              <X aria-hidden className="size-5" />
            ) : (
              <Menu aria-hidden className="size-5" />
            )}
          </button>
        </div>
      </div>
      <nav
        id="mobile-navigation"
        aria-label="Navigasi mobile"
        hidden={!mobileOpen}
        className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-[var(--line)] p-4 lg:hidden"
      >
        <div className="grid gap-1 [&>a]:flex [&>a]:min-h-11 [&>a]:items-center [&>a]:rounded-lg [&>a]:px-3 [&>a]:text-sm [&>a]:font-semibold [&>a:hover]:bg-[var(--bg-soft)]">
          <Link to="/courses" onClick={() => setMobileOpen(false)}>
            Katalog Kursus
          </Link>
          <Link to="/bootcamp" onClick={() => setMobileOpen(false)}>
            Bootcamp
          </Link>
          <Link to="/artikel" onClick={() => setMobileOpen(false)}>
            Artikel
          </Link>
          <a
            href={aiMedicalUrl}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => void openAiMedical(e)}
          >
            Arjuna Insight AI
          </a>
          {user && (
            <Link
              to={
                user.role === 'admin' ? '/admin' : user.role === 'mentor' ? '/mentor' : '/belajar'
              }
              onClick={() => setMobileOpen(false)}
            >
              Panel Saya
            </Link>
          )}
        </div>
        {!user && (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:hidden">
            <Button
              variant="outline"
              onClick={() => {
                setMobileOpen(false);
                navigate('/login');
              }}
            >
              Masuk
            </Button>
            <Button
              onClick={() => {
                setMobileOpen(false);
                navigate('/register');
              }}
            >
              Daftar
            </Button>
          </div>
        )}
        <button
          type="button"
          onClick={toggle}
          className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm font-semibold hover:bg-[var(--bg-soft)]"
        >
          {mode === 'dark' ? (
            <Sun aria-hidden className="size-4" />
          ) : (
            <Moon aria-hidden className="size-4" />
          )}
          {mode === 'dark' ? 'Mode terang' : 'Mode gelap'}
        </button>
      </nav>
    </header>
  );
}

function NavLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className={cn(
        'rounded-lg px-3.5 py-2 text-[14px] font-semibold text-[var(--fg-soft)] transition hover:bg-[var(--bg-soft)] hover:text-[var(--accent)]',
      )}
    >
      {children}
    </Link>
  );
}

import { Fragment } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ChevronsUpDown, ChevronRight, PanelLeft } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useAuthStore } from '../lib/auth-store.js';
import { useMediaUrl } from '../lib/media.js';
import { useSidebarCollapsed, toggleSidebar } from '../lib/sidebar-store.js';
import { cn } from '../lib/utils.js';
import { UserMenuDropdown } from './UserMenu.js';
import { NotificationCenter } from './NotificationCenter.js';

interface DashNavItem {
  key: string;
  label: string;
  icon: LucideIcon;
  /** Opsional: angka notifikasi (mis. pertanyaan belum dijawab). */
  badge?: number;
  /** Opsional: nama kategori/grup di sidebar (item berurutan dengan grup sama disatukan). */
  group?: string;
}

interface DashboardNavProps {
  caption: string;
  items: DashNavItem[];
  activeKey: string;
  onSelect: (key: string) => void;
}

/** Sidebar panel ala shadcn dashboard-01 + sidebar-07 (collapse jadi ikon). */
export function DashboardSidebar({ caption, items, activeKey, onSelect }: DashboardNavProps) {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const collapsed = useSidebarCollapsed();

  return (
    <>
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden border-r border-[var(--line)] bg-[var(--card)] transition-[width] duration-200 lg:flex',
          collapsed ? 'w-[72px]' : 'w-64',
        )}
      >
        {/* Header: brand — tinggi & garis pembatas disamakan dengan PanelHeader agar segaris */}
        {collapsed ? (
          <div className="flex h-12 shrink-0 items-center justify-center border-b border-[var(--line)] px-2">
            <img
              src="/logo.png"
              alt="Arjuna Insight"
              className="h-8 w-8 rounded-xl object-contain"
            />
          </div>
        ) : (
          <div className="flex h-16 shrink-0 items-center border-b border-[var(--line)] px-4">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <img
                src="/logo.png"
                alt="Arjuna Insight"
                className="h-9 w-9 shrink-0 rounded-xl object-contain"
              />
              <span className="truncate text-[15px] font-extrabold uppercase tracking-[0.08em]">
                Arjuna <span className="grad-text">Insight</span>
              </span>
            </div>
          </div>
        )}

        {/* Nav — caption panel tidak diulang di sini (sudah tampil sebagai breadcrumb di PanelHeader) */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-3 pt-2">
          {items.map((item, i) => {
            const prev = items[i - 1];
            const showHeader = Boolean(item.group) && item.group !== prev?.group;
            return (
              <Fragment key={item.key}>
                {showHeader && (
                  <>
                    {/* Garis pembatas antar grup (ala SB Admin) — tidak untuk grup pertama */}
                    {i > 0 && !collapsed && (
                      <div aria-hidden className="my-3 h-px bg-[var(--line)]" />
                    )}
                    <p
                      className={cn(
                        'px-2.5 pb-1 font-mono text-[9px] font-bold uppercase tracking-[0.18em] text-[var(--fg-soft)]/80',
                        collapsed && 'hidden',
                      )}
                    >
                      {item.group}
                    </p>
                  </>
                )}
                <button
                  key={item.key}
                  onClick={() => onSelect(item.key)}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    'group flex w-full items-center rounded-lg py-2.5 text-left text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                    collapsed ? 'justify-center px-0' : 'gap-3 px-2.5',
                    activeKey === item.key
                      ? 'bg-[var(--accent)]/15 font-semibold text-[var(--accent-hard)]'
                      : 'text-[var(--fg-soft)] hover:bg-[var(--bg-soft)] hover:text-[var(--fg)]',
                  )}
                >
                  <item.icon
                    aria-hidden
                    className={cn(
                      'size-4.5 shrink-0',
                      activeKey === item.key
                        ? 'text-[var(--accent)]'
                        : 'opacity-80 group-hover:opacity-100',
                    )}
                  />
                  {!collapsed && (
                    <>
                      <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
                      {item.badge != null && item.badge > 0 && (
                        <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white">
                          {item.badge}
                        </span>
                      )}
                      <ChevronRight
                        aria-hidden
                        className={cn(
                          'size-4 shrink-0 text-[var(--fg-soft)] transition-transform',
                          activeKey === item.key
                            ? 'rotate-90'
                            : 'opacity-0 transition-opacity group-hover:opacity-100',
                        )}
                      />
                    </>
                  )}
                </button>
              </Fragment>
            );
          })}
        </nav>

        {/* Footer user */}
        <div className={cn('border-t border-[var(--line)]', collapsed ? 'p-2' : 'p-3')}>
          {user && (
            <SidebarUserMenu
              name={user.name}
              email={user.email}
              role={user.role}
              collapsed={collapsed}
              onLogout={() => {
                navigate('/');
                logout();
              }}
            />
          )}
        </div>
      </aside>

      <div className="sticky top-0 z-30 flex w-full min-w-0 items-center gap-2 border-b border-[var(--line)] bg-[var(--card)] px-4 py-3 lg:hidden">
        <nav
          aria-label={caption}
          className="flex min-w-0 flex-1 gap-2 overflow-x-auto overscroll-x-contain"
        >
          {items.map((item) => (
            <button
              key={item.key}
              onClick={() => onSelect(item.key)}
              aria-current={activeKey === item.key ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] transition',
                activeKey === item.key
                  ? 'bg-[var(--accent)]/15 font-bold text-[var(--accent-hard)]'
                  : 'text-[var(--fg-soft)] hover:bg-[var(--bg-soft)]',
              )}
            >
              <item.icon aria-hidden className="size-4 shrink-0 opacity-80" />
              {item.label}
              {item.badge != null && item.badge > 0 && (
                <span className="ml-1.5 inline-block rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
        {(user?.role === 'mentor' || user?.role === 'admin') && (
          <div className="shrink-0">
            <NotificationCenter />
          </div>
        )}
        {user && (
          <div className="shrink-0">
            <SidebarUserMenu
              name={user.name}
              email={user.email}
              role={user.role}
              collapsed
              onLogout={() => {
                navigate('/');
                logout();
              }}
            />
          </div>
        )}
      </div>
    </>
  );
}

/** Header area konten ala sidebar-07: tombol PanelLeft + pemisah + breadcrumb. */
export function PanelHeader({ caption, activeLabel }: { caption: string; activeLabel: string }) {
  const collapsed = useSidebarCollapsed();
  const user = useAuthStore((s) => s.user);
  const showNotifications = user?.role === 'mentor' || user?.role === 'admin';
  return (
    <header
      className={cn(
        'sticky top-0 z-20 hidden items-center gap-2 border-b border-[var(--line)] bg-[var(--card)]/95 backdrop-blur transition-[height] ease-linear supports-[backdrop-filter]:bg-[var(--card)]/80 lg:flex',
        collapsed ? 'h-12' : 'h-16',
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 px-4">
        <button
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Buka sidebar' : 'Tutup sidebar'}
          title={collapsed ? 'Buka sidebar' : 'Tutup sidebar'}
          className="-ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--fg-soft)] transition hover:bg-[var(--bg-soft)] hover:text-[var(--fg)]"
        >
          <PanelLeft aria-hidden className="size-4" />
        </button>
        <span aria-hidden className="h-4 w-px shrink-0 bg-[var(--line-strong)]" />
        <nav className="flex min-w-0 items-center gap-1.5 text-sm" aria-label="Breadcrumb panel">
          <span className="hidden truncate text-[var(--fg-soft)] md:block">{caption}</span>
          <ChevronRight
            aria-hidden
            className="hidden size-4 shrink-0 text-[var(--fg-soft)] md:block"
          />
          <span className="truncate font-semibold">{activeLabel}</span>
        </nav>
      </div>
      {showNotifications && (
        <div className="flex items-center gap-2 px-4">
          <NotificationCenter />
        </div>
      )}
    </header>
  );
}

function SidebarUserMenu({
  name,
  email,
  role,
  collapsed,
  onLogout,
}: {
  name: string;
  email: string;
  role: string;
  collapsed: boolean;
  onLogout: () => void;
}) {
  const avatarUrl = useMediaUrl(useAuthStore((s) => s.user)?.avatarUrl);
  return (
    <UserMenuDropdown
      name={name}
      email={email}
      role={role}
      avatarUrl={avatarUrl}
      onLogout={onLogout}
      trigger={
        collapsed ? (
          <button
            aria-label="Menu akun"
            title={`${name} (${role})`}
            className="mx-auto grid h-9 w-9 place-items-center rounded-full outline-none transition focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={name}
                className="size-9 rounded-full border border-[var(--line-strong)] object-cover"
              />
            ) : (
              <span className="grid size-9 place-items-center rounded-full border border-[var(--line-strong)] bg-[var(--chip)] font-mono text-[11px] font-bold text-[var(--accent)]">
                {name.slice(0, 2).toUpperCase()}
              </span>
            )}
          </button>
        ) : (
          <button
            aria-label="Menu akun"
            className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left outline-none transition hover:bg-[var(--bg-soft)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={name}
                className="size-9 shrink-0 rounded-full border border-[var(--line-strong)] object-cover"
              />
            ) : (
              <span className="grid size-9 shrink-0 place-items-center rounded-full border border-[var(--line-strong)] bg-[var(--chip)] font-mono text-[11px] font-bold text-[var(--accent)]">
                {name.slice(0, 2).toUpperCase()}
              </span>
            )}
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-semibold">{name}</span>
              <span className="block truncate text-[11px] text-[var(--fg-soft)]">{email}</span>
            </span>
            <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-[var(--fg-soft)]" />
          </button>
        )
      }
    />
  );
}

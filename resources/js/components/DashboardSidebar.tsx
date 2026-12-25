import { Link, usePage } from '@inertiajs/react';
import { ChevronRight, ChevronsUpDown, PanelLeft } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';

import type { PanelNavItem } from '../lib/panel-nav';
import { togglePanelSidebar, usePanelSidebarCollapsed } from '../lib/panel-sidebar';
import { cn, mediaSrc } from '../lib/utils';
import type { AuthUser, PageProps } from '../types';
import { NotificationCenter } from './NotificationCenter';
import { UserMenuDropdown } from './UserMenu';

/**
 * Port `DashboardSidebar` + `PanelHeader` dari apps/web lama
 * (ala shadcn dashboard-01 / sidebar-07): sidebar bisa collapse jadi ikon,
 * menu dikelompokkan, dan di layar kecil berubah menjadi bilah tab horizontal.
 * Tautan memakai Inertia `Link` dan rute yang sudah ada di repo ini.
 */
export function DashboardSidebar({
    caption,
    items,
    activeKey,
}: {
    caption: string;
    items: PanelNavItem[];
    activeKey: string;
}) {
    const { props } = usePage<PageProps>();
    const user = props.auth.user;
    const collapsed = usePanelSidebarCollapsed();
    const butuhBadge = items.some((item) => item.badgeSumber === 'pertanyaan-belum-dijawab');
    const jumlahBelumDijawab = useJumlahBelumDijawab(butuhBadge);

    return (
        <>
            <aside
                className={cn(
                    'sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden border-r border-[#e6e3f1] bg-white transition-[width] duration-200 lg:flex',
                    collapsed ? 'w-[72px]' : 'w-64',
                )}
            >
                {/* Header brand — tinggi disamakan dengan PanelHeader agar segaris. */}
                {collapsed ? (
                    <div className="flex h-12 shrink-0 items-center justify-center border-b border-[#e6e3f1] px-2">
                        <Link
                            href="/"
                            aria-label="Arjuna Insight"
                            className="grid h-8 w-8 place-items-center rounded-xl"
                        >
                            <img src="/logo.png" alt="" className="h-8 w-8 rounded-xl object-contain" />
                        </Link>
                    </div>
                ) : (
                    <div className="flex h-16 shrink-0 items-center border-b border-[#e6e3f1] px-4">
                        <Link href="/" className="flex min-w-0 flex-1 items-center gap-2.5">
                            <img src="/logo.png" alt="" className="h-9 w-9 shrink-0 rounded-xl object-contain" />
                            <span className="truncate text-[15px] font-extrabold tracking-tight">
                                Arjuna{' '}
                                <span className="bg-gradient-to-r from-[#2443c8] to-[#7c2e9d] bg-clip-text text-transparent">
                                    Insight
                                </span>
                            </span>
                        </Link>
                    </div>
                )}

                <nav className="scroll-thin flex-1 space-y-0.5 overflow-y-auto px-3 pt-2 pb-3">
                    {items.map((item, i) => {
                        const prev = items[i - 1];
                        const showHeader = Boolean(item.group) && item.group !== prev?.group;
                        const active = activeKey === item.key;
                        const badge = item.badgeSumber === 'pertanyaan-belum-dijawab' ? jumlahBelumDijawab : null;
                        return (
                            <Fragment key={item.key}>
                                {showHeader && (
                                    <>
                                        {i > 0 && !collapsed && <div aria-hidden className="my-3 h-px bg-[#e6e3f1]" />}
                                        <p
                                            className={cn(
                                                'px-2.5 pb-1 font-mono text-[9px] font-bold tracking-[0.18em] text-[#556475]/80 uppercase',
                                                collapsed && 'hidden',
                                            )}
                                        >
                                            {item.group}
                                        </p>
                                    </>
                                )}
                                <Link
                                    href={item.href}
                                    title={collapsed ? item.label : undefined}
                                    aria-current={active ? 'page' : undefined}
                                    className={cn(
                                        'group flex w-full items-center rounded-lg py-2.5 text-left text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-[#2f57ef]',
                                        collapsed ? 'justify-center px-0' : 'gap-3 px-2.5',
                                        active
                                            ? 'bg-[#2f57ef]/15 font-semibold text-[#2443c8]'
                                            : 'text-[#556475] hover:bg-[#ebeffa] hover:text-[#192335]',
                                    )}
                                >
                                    <item.icon
                                        aria-hidden
                                        className={cn(
                                            'size-4.5 shrink-0',
                                            active ? 'text-[#2f57ef]' : 'opacity-80 group-hover:opacity-100',
                                        )}
                                    />
                                    {!collapsed && (
                                        <>
                                            <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
                                            {badge != null && badge > 0 && (
                                                <span className="rounded-full bg-[#2f57ef] px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold text-white">
                                                    {badge}
                                                </span>
                                            )}
                                            <ChevronRight
                                                aria-hidden
                                                className={cn(
                                                    'size-4 shrink-0 text-[#556475] transition-transform',
                                                    active
                                                        ? 'rotate-90'
                                                        : 'opacity-0 transition-opacity group-hover:opacity-100',
                                                )}
                                            />
                                        </>
                                    )}
                                </Link>
                            </Fragment>
                        );
                    })}
                </nav>

                {user && (
                    <div className={cn('border-t border-[#e6e3f1]', collapsed ? 'p-2' : 'p-3')}>
                        <SidebarUserMenu user={user} collapsed={collapsed} />
                    </div>
                )}
            </aside>

            {/* Versi mobile: bilah tab horizontal yang bisa digeser. */}
            <div className="sticky top-0 z-30 flex w-full min-w-0 items-center gap-2 border-b border-[#e6e3f1] bg-white px-4 py-3 lg:hidden">
                <nav
                    aria-label={caption}
                    className="scroll-thin flex min-w-0 flex-1 gap-2 overflow-x-auto overscroll-x-contain"
                >
                    {items.map((item) => {
                        const active = activeKey === item.key;
                        const badge = item.badgeSumber === 'pertanyaan-belum-dijawab' ? jumlahBelumDijawab : null;
                        return (
                            <Link
                                key={item.key}
                                href={item.href}
                                aria-current={active ? 'page' : undefined}
                                className={cn(
                                    'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 font-mono text-[11px] font-bold tracking-[0.14em] uppercase transition',
                                    active ? 'bg-[#2f57ef]/15 text-[#2443c8]' : 'text-[#556475] hover:bg-[#ebeffa]',
                                )}
                            >
                                <item.icon aria-hidden className="size-4 shrink-0 opacity-80" />
                                {item.label}
                                {badge != null && badge > 0 && (
                                    <span className="inline-block rounded-full bg-[#2f57ef] px-1.5 py-0.5 text-[10px] leading-none font-bold text-white">
                                        {badge}
                                    </span>
                                )}
                            </Link>
                        );
                    })}
                </nav>
                {user && (
                    <div className="shrink-0">
                        <NotificationCenter />
                    </div>
                )}
                {user && (
                    <div className="shrink-0">
                        <SidebarUserMenu user={user} collapsed />
                    </div>
                )}
            </div>
        </>
    );
}

/** Header area konten ala sidebar-07: tombol PanelLeft + pemisah + breadcrumb. */
export function PanelHeader({ caption, activeLabel }: { caption: string; activeLabel: string }) {
    const collapsed = usePanelSidebarCollapsed();
    const { props } = usePage<PageProps>();
    const user = props.auth.user;

    return (
        <header
            className={cn(
                'sticky top-0 z-20 hidden items-center gap-2 border-b border-[#e6e3f1] bg-white/95 backdrop-blur transition-[height] ease-linear supports-[backdrop-filter]:bg-white/80 lg:flex',
                collapsed ? 'h-12' : 'h-16',
            )}
        >
            <div className="flex min-w-0 flex-1 items-center gap-2 px-4">
                <button
                    type="button"
                    onClick={togglePanelSidebar}
                    aria-label={collapsed ? 'Buka sidebar' : 'Tutup sidebar'}
                    title={collapsed ? 'Buka sidebar' : 'Tutup sidebar'}
                    className="-ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#556475] transition hover:bg-[#ebeffa] hover:text-[#192335]"
                >
                    <PanelLeft aria-hidden className="size-4" />
                </button>
                <span aria-hidden className="h-4 w-px shrink-0 bg-[#d4dced]" />
                <nav className="flex min-w-0 items-center gap-1.5 text-sm" aria-label="Breadcrumb panel">
                    <span className="truncate text-[#556475]">{caption}</span>
                    {activeLabel && activeLabel !== caption && (
                        <>
                            <ChevronRight aria-hidden className="size-4 shrink-0 text-[#556475]" />
                            <span className="truncate font-semibold">{activeLabel}</span>
                        </>
                    )}
                </nav>
            </div>
            {user && (
                <div className="flex items-center gap-2 px-4">
                    <NotificationCenter />
                </div>
            )}
        </header>
    );
}

function SidebarUserMenu({ user, collapsed }: { user: AuthUser; collapsed: boolean }) {
    const avatar = user.avatarUrl ? (
        <img
            src={mediaSrc(user.avatarUrl)}
            alt={user.name}
            className="h-9 w-9 shrink-0 rounded-full border border-[#d4dced] object-cover"
        />
    ) : (
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#d4dced] bg-[#eef2ff] font-mono text-[11px] font-bold text-[#2f57ef]">
            {user.name.slice(0, 2).toUpperCase()}
        </span>
    );

    return (
        <UserMenuDropdown
            user={user}
            trigger={
                collapsed ? (
                    <button
                        type="button"
                        aria-label="Menu akun"
                        title={`${user.name} (${user.role})`}
                        className="mx-auto grid h-9 w-9 place-items-center rounded-full outline-none transition focus-visible:ring-2 focus-visible:ring-[#2f57ef]"
                    >
                        {avatar}
                    </button>
                ) : (
                    <button
                        type="button"
                        aria-label="Menu akun"
                        className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left outline-none transition hover:bg-[#ebeffa] focus-visible:ring-2 focus-visible:ring-[#2f57ef]"
                    >
                        {avatar}
                        <span className="min-w-0 flex-1 leading-tight">
                            <span className="block truncate text-sm font-semibold">{user.name}</span>
                            <span className="block truncate text-[11px] text-[#556475]">{user.email}</span>
                        </span>
                        <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-[#556475]" />
                    </button>
                )
            }
        />
    );
}

/**
 * Jumlah pertanyaan mentor yang belum dijawab untuk badge sidebar, dari API
 * sosial yang sudah ada (polling 30 detik seperti panel lama). `null` selama
 * belum termuat atau saat fitur tidak dibutuhkan.
 */
function useJumlahBelumDijawab(aktif: boolean): number | null {
    const [jumlah, setJumlah] = useState<number | null>(null);
    useEffect(() => {
        if (!aktif) return;
        let hidup = true;
        const muat = async () => {
            try {
                const res = await fetch('/api/discussions/mentor/unanswered-count', {
                    credentials: 'include',
                    headers: { Accept: 'application/json' },
                });
                if (!res.ok) return;
                const data = (await res.json()) as { count?: number };
                if (hidup && typeof data.count === 'number') setJumlah(data.count);
            } catch {
                // Biarkan angka lama; server mungkin sedang tidak tersedia.
            }
        };
        void muat();
        const timer = window.setInterval(() => void muat(), 30_000);
        return () => {
            hidup = false;
            window.clearInterval(timer);
        };
    }, [aktif]);
    return jumlah;
}

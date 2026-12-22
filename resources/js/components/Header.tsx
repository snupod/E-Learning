import { Link, usePage } from '@inertiajs/react';
import { BookOpen, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { cn } from '../lib/utils';
import type { PageProps } from '../types';
import { NotificationCenter } from './NotificationCenter';
import { UserMenuDropdown } from './UserMenu';

/**
 * Port disederhanakan dari apps/web/src/components/Header.tsx untuk kontrak
 * gelombang fondasi: nav publik Katalog/Artikel/Kontak; "Belajar Saya" bila
 * terautentik; menu mentor/admin bersyarat role di dropdown akun. Dropdown
 * Produk, AI/SSO, notifikasi, tema, dan prefetch katalog lama tidak diport.
 */
const PUBLIC_LINKS = [
    { label: 'Katalog', to: '/courses' },
    { label: 'Artikel', to: '/artikel' },
    { label: 'Kontak', to: '/hubungi-kami' },
];

export function Header() {
    const { props, url } = usePage<PageProps>();
    const user = props.auth.user;
    const [mobileOpen, setMobileOpen] = useState(false);
    const headerRef = useRef<HTMLElement>(null);

    useEffect(() => {
        if (!mobileOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setMobileOpen(false);
                headerRef.current?.querySelector<HTMLButtonElement>('[aria-controls="mobile-navigation"]')?.focus();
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

    const panelLink =
        user?.role === 'admin'
            ? { label: 'Panel Admin', to: '/admin' }
            : user?.role === 'mentor'
              ? { label: 'Panel Mentor', to: '/mentor' }
              : null;

    return (
        <header
            ref={headerRef}
            className="sticky top-0 z-40 border-b border-[#e6e3f1] bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-white/80"
        >
            <div className="flex h-16 items-center gap-2 px-4 sm:h-[72px] sm:gap-3 sm:px-10 lg:px-16 xl:px-20">
                <Link
                    href="/"
                    onClick={() => setMobileOpen(false)}
                    className="flex shrink-0 items-center gap-2 sm:gap-2.5"
                >
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#192335] font-mono text-xs font-bold text-white sm:h-10 sm:w-10">
                        AI
                    </span>
                    <span className="text-base leading-tight font-extrabold tracking-tight sm:text-xl">
                        Arjuna{' '}
                        <span className="block bg-gradient-to-r from-[#2443c8] to-[#7c2e9d] bg-clip-text text-transparent sm:inline">
                            Insight
                        </span>
                    </span>
                </Link>

                <nav aria-label="Navigasi utama" className="ml-4 hidden items-center gap-1 lg:flex">
                    {PUBLIC_LINKS.map((link) => (
                        <NavLink key={link.to} to={link.to} active={isActive(url, link.to)}>
                            {link.label}
                        </NavLink>
                    ))}
                    {user && (
                        <NavLink to="/belajar" active={isActive(url, '/belajar')}>
                            <BookOpen className="h-4 w-4" /> Belajar Saya
                        </NavLink>
                    )}
                    {panelLink && (
                        <NavLink to={panelLink.to} active={isActive(url, panelLink.to)}>
                            {panelLink.label}
                        </NavLink>
                    )}
                </nav>

                <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-2.5">
                    {user && <NotificationCenter />}
                    {user ? (
                        <UserMenuDropdown
                            user={user}
                            trigger={
                                <button
                                    type="button"
                                    aria-label="Menu akun"
                                    className="flex items-center gap-2 rounded-full transition outline-none focus-visible:ring-2 focus-visible:ring-[#2f57ef]"
                                >
                                    {user.avatarUrl ? (
                                        <img
                                            src={user.avatarUrl}
                                            alt={user.name}
                                            className="h-9 w-9 rounded-full border-2 border-[#d4dced] object-cover"
                                        />
                                    ) : (
                                        <span className="grid h-9 w-9 place-items-center rounded-full bg-[#eef2ff] font-mono text-xs font-bold text-[#2f57ef]">
                                            {user.name.slice(0, 2).toUpperCase()}
                                        </span>
                                    )}
                                    <span className="hidden max-w-40 truncate text-sm font-semibold sm:block">
                                        {user.name.split(' ')[0]}
                                    </span>
                                </button>
                            }
                        />
                    ) : (
                        <div className="hidden items-center gap-2.5 sm:flex">
                            <Link
                                href="/login"
                                className="inline-flex h-9 items-center justify-center rounded-lg border-2 border-[#d4dced] px-4 text-[13px] font-semibold transition hover:border-[#2f57ef] hover:text-[#2f57ef]"
                            >
                                Masuk
                            </Link>
                            <Link
                                href="/register"
                                className="inline-flex h-9 items-center justify-center rounded-lg bg-gradient-to-r from-[#2443c8] to-[#7c2e9d] px-4 text-[13px] font-semibold text-white transition hover:shadow-[0_14px_32px_-18px_rgba(25,35,53,0.22)]"
                            >
                                Daftar
                            </Link>
                        </div>
                    )}
                    <button
                        type="button"
                        aria-label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
                        aria-expanded={mobileOpen}
                        aria-controls="mobile-navigation"
                        onClick={() => setMobileOpen((open) => !open)}
                        className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-[#ebeffa] focus-visible:ring-2 focus-visible:ring-[#2f57ef] focus-visible:outline-none lg:hidden"
                    >
                        {mobileOpen ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
                    </button>
                </div>
            </div>

            <nav
                id="mobile-navigation"
                aria-label="Navigasi mobile"
                hidden={!mobileOpen}
                className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-[#e6e3f1] p-4 lg:hidden"
            >
                <div className="grid gap-1 [&>a]:flex [&>a]:min-h-11 [&>a]:items-center [&>a]:gap-2 [&>a]:rounded-lg [&>a]:px-3 [&>a]:text-sm [&>a]:font-semibold [&>a:hover]:bg-[#ebeffa]">
                    {PUBLIC_LINKS.map((link) => (
                        <Link key={link.to} href={link.to} onClick={() => setMobileOpen(false)}>
                            {link.label}
                        </Link>
                    ))}
                    {user && (
                        <Link href="/belajar" onClick={() => setMobileOpen(false)}>
                            <BookOpen className="h-4 w-4" /> Belajar Saya
                        </Link>
                    )}
                    {panelLink && (
                        <Link href={panelLink.to} onClick={() => setMobileOpen(false)}>
                            {panelLink.label}
                        </Link>
                    )}
                </div>
                {!user && (
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:hidden">
                        <Link
                            href="/login"
                            onClick={() => setMobileOpen(false)}
                            className="inline-flex h-11 items-center justify-center rounded-lg border-2 border-[#d4dced] px-5 text-sm font-semibold"
                        >
                            Masuk
                        </Link>
                        <Link
                            href="/register"
                            onClick={() => setMobileOpen(false)}
                            className="inline-flex h-11 items-center justify-center rounded-lg bg-gradient-to-r from-[#2443c8] to-[#7c2e9d] px-5 text-sm font-semibold text-white"
                        >
                            Daftar
                        </Link>
                    </div>
                )}
            </nav>
        </header>
    );
}

function isActive(url: string, to: string): boolean {
    const path = url.split('?')[0];
    return path === to || path.startsWith(`${to}/`);
}

function NavLink({ to, active, children }: { to: string; active: boolean; children: ReactNode }) {
    return (
        <Link
            href={to}
            aria-current={active ? 'page' : undefined}
            className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[14px] font-semibold text-[#556475] transition hover:bg-[#ebeffa] hover:text-[#2f57ef]',
                active && 'bg-[#ebeffa] text-[#2f57ef]',
            )}
        >
            {children}
        </Link>
    );
}

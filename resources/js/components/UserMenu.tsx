import { router, usePage } from '@inertiajs/react';
import { BookOpen, GraduationCap, LayoutDashboard, LogOut, Newspaper, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';

import type { AuthUser } from '../types';
import { LABEL_PERAN, panelPeran } from '../lib/panel-nav';
import { mediaSrc } from '../lib/utils';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from './ui/dropdown-menu';

/**
 * Port disederhanakan dari apps/web/src/components/UserMenu.tsx:
 * tema gelap + AccountDialog (store lama) dibuang; navigasi/panel/keluar
 * kini lewat Inertia (`/belajar`, `/mentor`, `/admin/artikel`, `/admin`, `/profil`,
 * POST `/logout`). POST `/logout` adalah handler web identitas gelombang auth berikutnya.
 */
export function UserMenuDropdown({ user, trigger }: { user: AuthUser; trigger: ReactNode }) {
    const initials = user.name.slice(0, 2).toUpperCase();
    const { url } = usePage();
    const panel = panelPeran(user.role);
    // Tautan panel disembunyikan saat sudah berada di panel itu.
    const diPanel = panel !== null && url.startsWith(panel.href);

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
            <DropdownMenuContent className="w-64">
                <DropdownMenuLabel className="p-0 font-normal">
                    <div className="flex items-center gap-2.5 px-2 py-1.5 text-left text-sm">
                        {user.avatarUrl ? (
                            <img
                                src={mediaSrc(user.avatarUrl)}
                                alt={user.name}
                                className="h-8 w-8 rounded-full border border-[#d4dced] object-cover"
                            />
                        ) : (
                            <span className="grid h-8 w-8 place-items-center rounded-full bg-[#eef2ff] font-mono text-[10px] font-bold text-[#2f57ef]">
                                {initials}
                            </span>
                        )}
                        <div className="grid min-w-0 flex-1 leading-tight">
                            <span className="truncate font-semibold">{user.name}</span>
                            <span className="truncate font-mono text-[11px] text-[#556475]">{user.email}</span>
                        </div>
                    </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {user.role === 'student' && (
                    <DropdownMenuItem onSelect={() => router.visit('/belajar')}>
                        <BookOpen /> Belajar Saya
                    </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => router.visit('/profil')}>
                    <UserRound /> Profil Saya
                    <span className="ml-auto font-mono text-[9px] tracking-widest text-[#556475] uppercase">
                        {LABEL_PERAN[user.role]}
                    </span>
                </DropdownMenuItem>
                {panel && user.role !== 'student' && !diPanel && (
                    <DropdownMenuItem onSelect={() => router.visit(panel.href)}>
                        {user.role === 'admin' ? (
                            <LayoutDashboard />
                        ) : user.role === 'writer' ? (
                            <Newspaper />
                        ) : (
                            <GraduationCap />
                        )}
                        Buka {panel.label}
                    </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                    onSelect={() => router.post('/logout')}
                    className="text-[#f4282d] focus:text-[#f4282d] data-[highlighted]:text-[#f4282d]"
                >
                    <LogOut /> Keluar
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

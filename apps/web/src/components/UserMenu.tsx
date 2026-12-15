import { lazy, Suspense, useState, type ReactNode } from 'react';
import {
  BookOpen,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Moon,
  Sun,
  UserRound,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { useTheme } from '../lib/theme.js';
const AccountDialog = lazy(() =>
  import('./AccountDialog.js').then((m) => ({ default: m.AccountDialog })),
);
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/DropdownMenu.js';

/** Menu akun: info pengguna, belajar, profil, panel (admin/mentor), tema, keluar. */
export function UserMenuDropdown({
  name,
  email,
  role,
  avatarUrl,
  trigger,
  onPanel,
  onProfile,
  onLogout,
}: {
  name: string;
  email: string;
  role: string;
  avatarUrl?: string;
  trigger: ReactNode;
  /** Untuk admin/mentor: buka panel dari menu profil. */
  onPanel?: () => void;
  /** Jika tidak diisi, "Profil Saya" membuka dialog akun. */
  onProfile?: () => void;
  onLogout: () => void;
}) {
  const initials = name.slice(0, 2).toUpperCase();
  const { mode, toggle } = useTheme();
  const [dialogOpen, setDialogOpen] = useState(false);
  const navigate = useNavigate();
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent className="w-64">
          <DropdownMenuLabel className="p-0 font-normal">
            <div className="flex items-center gap-2.5 px-2 py-1.5 text-left text-sm">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={name}
                  className="h-8 w-8 rounded-full border border-[var(--line-strong)] object-cover"
                />
              ) : (
                <span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--chip)] font-mono text-[10px] font-bold text-[var(--accent)]">
                  {initials}
                </span>
              )}
              <div className="grid min-w-0 flex-1 text-left leading-tight">
                <span className="truncate font-semibold">{name}</span>
                <span className="truncate font-mono text-[11px] text-[var(--fg-soft)]">
                  {email}
                </span>
              </div>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {/* Bagian "Belajar Saya" hanya untuk peserta (siswa) — disembunyikan untuk Instruktur & Admin */}
          {role === 'student' && (
            <DropdownMenuItem onSelect={() => navigate('/belajar')}>
              <BookOpen /> Belajar Saya
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => (onProfile ? onProfile() : setDialogOpen(true))}>
            <UserRound /> Profil Saya
            <span className="ml-auto font-mono text-[9px] uppercase tracking-widest text-[var(--fg-soft)]">
              {role === 'student' ? 'Siswa' : role}
            </span>
          </DropdownMenuItem>
          {onPanel && (
            <DropdownMenuItem onSelect={onPanel}>
              {role === 'admin' ? <LayoutDashboard /> : <GraduationCap />} Buka Panel{' '}
              {role === 'admin' ? 'Admin' : 'Instructor'}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={toggle}>
            {mode === 'dark' ? <Sun /> : <Moon />} Mode {mode === 'dark' ? 'Terang' : 'Gelap'}
            <span className="ml-auto font-mono text-[9px] uppercase tracking-widest text-[var(--fg-soft)]">
              {mode === 'dark' ? 'GELAP' : 'TERANG'}
            </span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={onLogout}
            className="text-[var(--stamp)] focus:text-[var(--stamp)] data-[highlighted]:text-[var(--stamp)]"
          >
            <LogOut /> Keluar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {dialogOpen && (
        <Suspense fallback={null}>
          <AccountDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
        </Suspense>
      )}
    </>
  );
}

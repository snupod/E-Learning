import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { changePassword, me, presignUpload, updateMe } from '../lib/api.js';
import { useMediaUrl } from '../lib/media.js';
import { useAuthStore } from '../lib/auth-store.js';
import { ChartCard } from './ui/ChartCard.js';
import { Button, Input, Label, Textarea } from './ui/inputs.js';
import { errMsg } from '../lib/utils.js';
import { Alert, AlertDescription } from './ui/alert.js';
import { toast } from '../lib/toast.js';

/** Form edit profil (avatar, nama, bio). Dipakai halaman Pengaturan & dialog akun. */
export function ProfilForm() {
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [uploading, setUploading] = useState(false);
  const avatarKey = user?.avatarUrl ?? '';
  const avatarUrl = useMediaUrl(avatarKey);

  useEffect(() => {
    me()
      .then((u) => {
        setName(u.name);
        setBio(u.bio ?? '');
      })
      .catch(() => undefined);
  }, []);

  const setUser = useAuthStore((st) => st.setUser);
  const mv = useMutation({
    mutationFn: (patch: { name?: string; bio?: string; avatarUrl?: string }) => updateMe(patch),
    onSuccess: (updated) => {
      // Perbarui store auth agar avatar/nama langsung tampil di seluruh UI
      // tanpa perlu refresh halaman.
      setUser(updated);
      toast.success('Profil tersimpan.');
      qc.invalidateQueries({ queryKey: ['auth-me'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const pickAvatar = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const presign = await presignUpload({
        kind: 'avatar',
        filename: file.name,
        contentType: file.type,
        size: file.size,
      });
      await fetch(presign.url, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      await mv.mutateAsync({ avatarUrl: presign.key });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setUploading(false);
    }
  };

  return (
    <ChartCard className="px-6 py-8">
      <div className="mb-6 flex items-center gap-4">
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={name}
            className="h-16 w-16 rounded-full border-2 border-[var(--line-strong)] object-cover"
          />
        ) : (
          <span className="grid h-16 w-16 place-items-center rounded-full bg-[var(--bg-soft)] font-mono text-lg font-bold">
            {(name || user?.name || 'A').slice(0, 2).toUpperCase()}
          </span>
        )}
        <label className="cursor-pointer font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--accent)] underline">
          {uploading ? 'Mengunggah…' : 'Ganti Foto'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => void pickAvatar(e.target.files?.[0])}
          />
        </label>
        <span className="ml-auto font-mono text-[10px] text-[var(--fg-soft)]">
          JPG/PNG/WEBP · ≤ 2 MB
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <Label htmlFor="aname">Nama tampilan</Label>
          <Input id="aname" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="aemail">Email (tidak bisa diubah)</Label>
          <Input id="aemail" value={user?.email ?? ''} disabled />
        </div>
        <div className="md:col-span-2">
          <Label htmlFor="abio">Bio</Label>
          <Textarea
            id="abio"
            rows={4}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Spesialisasi, institusi, minat belajar…"
          />
        </div>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Button onClick={() => mv.mutate({ name, bio })} disabled={mv.isPending || uploading}>
          {mv.isPending ? 'Menyimpan…' : 'Simpan Profil'}
        </Button>
      </div>
    </ChartCard>
  );
}

/** Form ganti password. Dipakai halaman Pengaturan & dialog akun. */
export function PasswordForm() {
  // Ambil profil terbaru dari API (bukan cache store) supaya flag hasUserPassword akurat.
  const { data: freshUser } = useQuery({ queryKey: ['me', 'password-form'], queryFn: me, staleTime: 0, gcTime: 0 });
  const storeUser = useAuthStore((s) => s.user);
  const user = freshUser ?? storeUser;
  const noCurrent = Boolean(user && user.hasUserPassword === false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');

  const change = useMutation({
    mutationFn: () => changePassword(noCurrent ? '' : current, next),
    onSuccess: () => {
      toast.success('Password berhasil diganti.');
      setCurrent('');
      setNext('');
      setConfirm('');
    },
    onError: (e) => {
      toast.error(errMsg(e));
    },
  });

  const valid = (noCurrent || current.length > 0) && next.length >= 8 && next === confirm;

  return (
    <ChartCard className="px-6 py-8">
      <div className="grid max-w-xl gap-4">
        <div className={noCurrent ? "hidden" : ""}>
          <Label htmlFor="cp-cur">Password saat ini</Label>
          <Input
            id="cp-cur"
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
          />
        </div>
        {noCurrent && (
          <p className="text-sm opacity-80">
            Akunmu terhubung ke Google. Atur password pertama kali untuk bisa masuk dengan email &amp; password.
          </p>
        )}
        <div>
          <Label htmlFor="cp-new">Password baru (min. 8 karakter)</Label>
          <Input
            id="cp-new"
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
          />
        </div>
        <div>
          <Label htmlFor="cp-conf">Ulangi password baru</Label>
          <Input
            id="cp-conf"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
          />
        </div>
        {next && confirm && next !== confirm && (
          <Alert variant="destructive">
            <AlertDescription>Konfirmasi belum sama dengan password baru.</AlertDescription>
          </Alert>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => change.mutate()} disabled={!valid || change.isPending}>
            {change.isPending ? 'Menyimpan…' : 'Ganti Password'}
          </Button>
        </div>
      </div>
    </ChartCard>
  );
}

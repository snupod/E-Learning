import { useEffect, useState, type ComponentProps, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Eye, EyeOff } from 'lucide-react';
import {
  login,
  requestPasswordReset,
  verifyPasswordResetCode,
  resetPassword,
  register,
  loginWithGoogle,
  verifyEmailCode,
  resendEmailCode,
  type EmailVerificationPayload,
  type SignInPayload,
} from '../lib/api.js';
import { isExternalUrl, redirectExternalNext } from '../lib/sso.js';
import { useAuthStore } from '../lib/auth-store.js';
import { Header } from '../components/Header.js';
import { GoogleSignIn } from '../components/GoogleSignIn.js';
import { ChartCard } from '../components/ui/ChartCard.js';
import { Button, Input, Label } from '../components/ui/inputs.js';
import { toast } from '../lib/toast.js';

function PasswordInput({ className = '', ...props }: Omit<ComponentProps<typeof Input>, 'type'>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative mt-1">
      <Input {...props} type={visible ? 'text' : 'password'} className={`pr-10 ${className}`} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Sembunyikan kata sandi' : 'Perlihatkan kata sandi'}
        title={visible ? 'Sembunyikan kata sandi' : 'Perlihatkan kata sandi'}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--fg-soft)] transition hover:text-[var(--fg)]"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function LoginPage() {
  const [params] = useSearchParams();
  if (params.get('mode') === 'forgot') return <ForgotPassword />;
  return <AuthPage key="login" registering={false} />;
}

function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [code, setCode] = useState('');
  const [codeVerified, setCodeVerified] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (challengeId && codeVerified && newPassword !== confirmPassword) {
      setError('Konfirmasi kata sandi belum cocok.');
      return;
    }
    setBusy(true);
    try {
      if (challengeId && codeVerified) {
        await resetPassword({ email, challengeId, code, newPassword });
        setDone(true);
        setMessage('Kata sandi berhasil diperbarui. Silakan masuk kembali.');
      } else if (challengeId) {
        await verifyPasswordResetCode({ email, challengeId, code });
        setCodeVerified(true);
        setMessage('Kode terverifikasi. Silakan atur kata sandi baru Anda.');
      } else {
        const result = await requestPasswordReset(email);
        setChallengeId(result.challengeId);
        setResendIn(30);
      }
    } catch (err) {
      setError(
        String(
          (err as { response?: { data?: { message?: string } } }).response?.data?.message ??
          'Permintaan gagal. Silakan coba lagi.',
        ),
      );
    } finally {
      setBusy(false);
    }
  };
  const resendCode = async () => {
    if (busy || !email) return;
    setError('');
    setBusy(true);
    try {
      await requestPasswordReset(email);
      setCode('');
      setCodeVerified(false);
      setResendIn(30);
      toast.success('Kode pemulihan baru sudah dikirim.');
    } catch (err) {
      setError(
        String(
          (err as { response?: { data?: { message?: string } } }).response?.data?.message ??
          'Gagal mengirim ulang kode.',
        ),
      );
    } finally {
      setBusy(false);
    }
  };
  const backToEmail = () => {
    setChallengeId('');
    setCode('');
    setCodeVerified(false);
    setResendIn(0);
    setMessage('');
    setError('');
  };
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-14">
        <ChartCard className="w-full max-w-md px-6 py-8">
          <h1 className={challengeId && !done ? 'text-2xl font-bold' : 'mb-6 text-2xl font-bold'}>
            {challengeId && !done
              ? codeVerified
                ? 'Atur kata sandi baru'
                : 'Verifikasi kode pemulihan'
              : 'Lupa kata sandi'}
          </h1>
          {challengeId && !done && (
            <p className="mt-1 mb-6 text-sm text-[var(--fg-soft)]">
              {codeVerified ? (
                <>
                  Buat kata sandi baru untuk <strong className="break-all">{email}</strong>.
                </>
              ) : (
                <>
                  Masukkan kode 6 digit yang dikirim ke{' '}
                  <strong className="break-all">{email}</strong>. Periksa folder spam jika belum
                  masuk.
                </>
              )}
            </p>
          )}
          {(!challengeId || codeVerified) && message && !done && (
            <p role="status" className="mt-3 mb-2 text-sm">
              {message}
            </p>
          )}
          {done && (
            <p role="status" className="text-sm">
              {message}
            </p>
          )}
          {!done && (
            <form onSubmit={submit} className="space-y-4">
              {!challengeId && (
                <div>
                  <Label htmlFor="forgot-email">Email</Label>
                  <Input
                    id="forgot-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@rumah-sakit.id"
                  />
                </div>
              )}
              {challengeId && !codeVerified && (
                <div>
                  <Label htmlFor="forgot-code">Kode pemulihan (6 digit)</Label>
                  <Input
                    id="forgot-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    minLength={6}
                    maxLength={6}
                    required
                    autoFocus
                    disabled={busy}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="text-center font-mono text-2xl font-bold tracking-[0.5em]"
                    aria-describedby="forgot-code-help"
                  />
                  <p id="forgot-code-help" role="status" className="mt-2 text-xs text-[var(--fg-soft)]">
                    Kode berlaku 10 menit. Maksimal 5 percobaan.
                  </p>
                </div>
              )}
              {challengeId && codeVerified && (
                <>
                  <div>
                    <Label htmlFor="forgot-new-password">Kata sandi baru</Label>
                    <PasswordInput
                      id="forgot-new-password"
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={72}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <p className="mt-1 text-xs text-[var(--fg-soft)]">Minimal 8 karakter.</p>
                  </div>
                  <div>
                    <Label htmlFor="forgot-confirm-password">Konfirmasi kata sandi</Label>
                    <PasswordInput
                      id="forgot-confirm-password"
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={72}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                    <p className="mt-1 text-xs text-[var(--fg-soft)]">Minimal 8 karakter.</p>
                  </div>
                </>
              )}
              {error && (
                <p role="alert" className="text-sm text-red-600">
                  {error}
                </p>
              )}
              <Button
                type="submit"
                disabled={busy || (Boolean(challengeId) && !codeVerified && code.length !== 6)}
                className="w-full"
              >
                {busy
                  ? 'Memproses…'
                  : challengeId
                    ? codeVerified
                      ? 'Simpan kata sandi'
                      : 'Verifikasi kode'
                    : 'Kirim kode pemulihan'}
              </Button>
            </form>
          )}
          {challengeId && !done && !codeVerified && (
            <div className="mt-4 space-y-3 text-center">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={busy || resendIn > 0}
                onClick={() => void resendCode()}
              >
                {resendIn > 0 ? `Kirim ulang dalam ${resendIn} detik` : 'Kirim ulang kode'}
              </Button>
              <button
                type="button"
                disabled={busy}
                className="text-sm text-[var(--accent)] underline"
                onClick={backToEmail}
              >
                Kembali / ganti email
              </button>
            </div>
          )}
          <Link to="/login" className="mt-5 block text-right text-sm underline">
            Kembali ke halaman masuk
          </Link>
        </ChartCard>
      </main>
    </div>
  );
}
export function RegisterPage() {
  return <AuthPage key="register" registering />;
}

function AuthPage({ registering }: { registering: boolean }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [challenge, setChallenge] = useState<EmailVerificationPayload | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!challenge) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [challenge]);

  const finish = async (payload: SignInPayload) => {
    if ('requiresEmailVerification' in payload) {
      setChallenge(payload);
      setCode('');
      setPassword('');
      setNow(Date.now());
      return;
    }
    setAuth(payload);
    const next = params.get('next');
    if (isExternalUrl(next)) {
      await redirectExternalNext(next as string);
      return;
    }
    navigate(
      next?.startsWith('/') && !next.startsWith('//') ? next : dashboardFor(payload.user.role),
    );
  };

  const run = async (action: () => Promise<void>) => {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      await action();
    } catch (e) {
      const message = (e as { response?: { data?: { message?: string } } }).response?.data?.message;
      setError(String(message ?? 'Permintaan gagal. Silakan coba lagi.'));
    } finally {
      setLoading(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      if (challenge) await finish(await verifyEmailCode(challenge.challengeId, code));
      else if (registering)
        await finish(await register({ name, email, password, role: 'student' }));
      else await finish(await login({ email, password }));
    });
  };

  const resend = () =>
    void run(async () => {
      if (!challenge) return;
      const result = await resendEmailCode(challenge.challengeId);
      setChallenge(result);
      setNow(Date.now());
      setCode('');
      toast.success('Kode baru sudah dikirim. Gunakan kode dari email terbaru.');
    });
  const resendIn = challenge
    ? Math.max(0, Math.ceil((Date.parse(challenge.resendAvailableAt) - now) / 1000))
    : 0;
  const expired = challenge ? Date.parse(challenge.expiresAt) <= now : false;
  const query = params.toString() ? `?${params.toString()}` : '';

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <div className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-14">
        <ChartCard className="w-full max-w-md px-6 py-8">
          <h1 className={challenge || !registering ? 'text-2xl font-bold' : 'mb-6 text-2xl font-bold'}>
            {challenge
              ? 'Verifikasi kode OTP'
              : registering
                ? 'Daftar akun baru'
                : 'Masuk ke lembar belajar'}
          </h1>
          {(challenge || !registering) && (
            <p className="mt-1 mb-6 text-sm text-[var(--fg-soft)]">
              {challenge ? (
                <>
                  Masukkan kode 6 digit yang dikirim ke{' '}
                  <strong className="break-all">{challenge.email}</strong>. Periksa folder spam jika
                  belum masuk.
                </>
              ) : (
                'Akses kursus, progres, dan sertifikat Anda.'
              )}
            </p>
          )}
          {!challenge && (
            <GoogleSignIn
              disabled={loading}
              text={registering ? 'signup_with' : 'continue_with'}
              onCredential={(credential) => {
                void run(async () =>
                  finish(await loginWithGoogle(credential, registering ? 'register' : 'login')),
                );
              }}
            />
          )}
          <form onSubmit={submit} className="space-y-4">
            {challenge ? (
              <div>
                <Label htmlFor="verification-code">Kode OTP (6 digit)</Label>
                <Input
                  id="verification-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  minLength={6}
                  maxLength={6}
                  required
                  autoFocus
                  disabled={loading}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="text-center font-mono text-2xl font-bold tracking-[0.5em]"
                  aria-describedby="code-help"
                />
                <p id="code-help" role="status" className="mt-2 text-xs text-[var(--fg-soft)]">
                  {expired
                    ? 'Kode sudah kedaluwarsa. Kirim ulang untuk mendapat kode baru.'
                    : 'Kode berlaku 10 menit. Maksimal 5 percobaan.'}
                </p>
              </div>
            ) : (
              <>
                {registering && (
                  <div>
                    <Label htmlFor="name">Nama lengkap</Label>
                    <Input
                      id="name"
                      autoComplete="name"
                      required
                      minLength={2}
                      maxLength={80}
                      disabled={loading}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="dr. Ananda Putri"
                    />
                  </div>
                )}
                <div>
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    disabled={loading}
                    maxLength={160}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="nama@rumah-sakit.id"
                  />
                </div>
                <div>
                  <Label htmlFor="password">
                    {registering ? 'Password (min. 8 karakter)' : 'Password'}
                  </Label>
                  <PasswordInput
                    id="password"
                    autoComplete={registering ? 'new-password' : 'current-password'}
                    required
                    disabled={loading}
                    minLength={registering ? 8 : 1}
                    maxLength={72}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                  {!registering && (
                    <Link to="/login?mode=forgot" className="mt-2 block text-right text-sm underline">
                      Lupa kata sandi?
                    </Link>
                  )}
                </div>
              </>
            )}
            {error && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
            {registering && !challenge && (
              <p className="text-xs leading-relaxed text-[var(--fg-soft)]">
                Dengan mendaftar, Anda menyetujui{' '}
                <Link to="/ketentuan" className="font-semibold text-[var(--accent)] underline">
                  Syarat &amp; Ketentuan
                </Link>{' '}
                serta{' '}
                <Link to="/privasi" className="font-semibold text-[var(--accent)] underline">
                  Kebijakan Privasi
                </Link>{' '}
                Arjuna Insight.
              </p>
            )}
            <Button
              type="submit"
              disabled={loading || expired || (!!challenge && code.length !== 6)}
              className="w-full"
            >
              {loading
                ? 'Memproses...'
                : challenge
                  ? 'Verifikasi & masuk'
                  : registering
                    ? 'Daftar'
                    : 'Masuk'}
            </Button>
          </form>
          {challenge ? (
            <div className="mt-4 space-y-3 text-center">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={loading || resendIn > 0}
                onClick={resend}
              >
                {resendIn > 0 ? `Kirim ulang dalam ${resendIn} detik` : 'Kirim ulang kode'}
              </Button>
              <button
                type="button"
                disabled={loading}
                className="text-sm text-[var(--accent)] underline"
                onClick={() => {
                  setChallenge(null);
                  setCode('');
                  setError('');
                }}
              >
                Kembali / ganti email
              </button>
            </div>
          ) : (
            <>
              <p className="mt-4 text-center text-sm text-[var(--fg-soft)]">
                {registering ? 'Sudah terdaftar? ' : 'Belum punya akun? '}
                <Link
                  className="text-[var(--accent)] underline"
                  to={`${registering ? '/login' : '/register'}${query}`}
                >
                  {registering ? 'Masuk' : 'Daftar di sini'}
                </Link>
              </p>
              {registering && (
                <details className="mt-3 text-center text-sm text-[var(--fg-soft)]">
                  <summary className="cursor-pointer select-none font-medium hover:text-[var(--fg)]">
                    Ingin mengajar?
                  </summary>
                  <p className="mt-1.5 text-xs">Hubungi admin untuk dibuatkan akun mentor.</p>
                </details>
              )}
            </>
          )}
        </ChartCard>
      </div>
    </div>
  );
}

function dashboardFor(role: string): string {
  if (role === 'mentor') return '/mentor';
  if (role === 'admin') return '/admin';
  return '/belajar';
}

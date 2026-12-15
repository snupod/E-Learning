import { useEffect, useRef, useState } from 'react';
import { googleConfig } from '../lib/api.js';

interface GoogleIdentity {
  initialize(config: {
    client_id: string;
    nonce: string;
    callback: (response: { credential: string }) => void;
    auto_select: boolean;
  }): void;
  renderButton(
    container: HTMLElement,
    options: {
      type: string;
      theme: string;
      size: string;
      text: string;
      locale: string;
      width: number;
    },
  ): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentity } };
  }
}

let scriptPromise: Promise<GoogleIdentity> | undefined;
function loadGoogleIdentity(): Promise<GoogleIdentity> {
  if (window.google?.accounts.id) return Promise.resolve(window.google.accounts.id);
  scriptPromise ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    const fail = () => {
      window.clearTimeout(timeout);
      script.remove();
      scriptPromise = undefined;
      reject(new Error('Google tidak dapat dimuat. Periksa koneksi lalu coba lagi.'));
    };
    const timeout = window.setTimeout(fail, 15_000);
    script.onload = () => {
      window.clearTimeout(timeout);
      if (window.google?.accounts.id) resolve(window.google.accounts.id);
      else fail();
    };
    script.onerror = fail;
    document.head.append(script);
  });
  return scriptPromise;
}

export function GoogleSignIn({
  disabled,
  onCredential,
  text = 'continue_with',
}: {
  disabled: boolean;
  onCredential: (credential: string) => void;
  /** Label tombol Google: 'signup_with' (Daftar) atau 'continue_with' (Lanjutkan). */
  text?: 'signup_with' | 'continue_with';
}) {
  const container = useRef<HTMLDivElement>(null);
  const latest = useRef({ disabled, onCredential });
  const [status, setStatus] = useState('Memuat login Google...');
  const [unavailable, setUnavailable] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    latest.current = { disabled, onCredential };
  }, [disabled, onCredential]);

  useEffect(() => {
    let active = true;
    const element = container.current;
    void (async () => {
      const config = await googleConfig();
      if (!active) return;
      if (!config.clientId || !config.nonce) {
        setUnavailable(true);
        setStatus('');
        return;
      }
      const identity = await loadGoogleIdentity();
      if (!active || !element) return;
      identity.initialize({
        client_id: config.clientId,
        nonce: config.nonce,
        auto_select: false,
        callback: ({ credential }) => {
          if (active && !latest.current.disabled) latest.current.onCredential(credential);
        },
      });
      identity.renderButton(element, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text,
        locale: 'id',
        width: Math.min(element.clientWidth, 400),
      });
      setStatus('');
    })().catch(() => {
      if (active)
        setStatus('Google tidak dapat dimuat. Coba lagi atau gunakan email dan password.');
    });
    return () => {
      active = false;
      element?.replaceChildren();
    };
  }, [retry]);

  if (unavailable) return null;

  return (
    <div className="mb-5 space-y-3">
      <div
        ref={container}
        className={disabled ? 'pointer-events-none opacity-60' : ''}
        aria-disabled={disabled}
      />
      {status && (
        <p role="status" className="text-center text-sm text-[var(--fg-soft)]">
          {status}
        </p>
      )}
      {status.startsWith('Google tidak') && (
        <button
          type="button"
          onClick={() => {
            setStatus('Memuat login Google...');
            setRetry((n) => n + 1);
          }}
          className="w-full text-sm text-[var(--accent)] underline"
        >
          Muat ulang Google
        </button>
      )}
      <div className="flex items-center gap-3 text-xs text-[var(--fg-soft)]">
        <span className="h-px flex-1 bg-[var(--line)]" />
        atau gunakan email
        <span className="h-px flex-1 bg-[var(--line)]" />
      </div>
    </div>
  );
}

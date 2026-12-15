import { useState } from 'react';
import { verifyCertificate } from '../lib/api.js';
import { Header } from '../components/Header.js';
import { ChartCard } from '../components/ui/ChartCard.js';
import { Stamp } from '../components/ui/Stamp.js';
import { Button, Input, Label } from '../components/ui/inputs.js';
import type { VerifyResult } from '../lib/types.js';
import { Alert, AlertDescription } from '../components/ui/alert.js';
import { toast } from '../lib/toast.js';

export function Verify() {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [loading, setLoading] = useState(false);

  const check = async () => {
    setLoading(true);
    setResult(null);
    try {
      const data = await verifyCertificate(code.trim().toUpperCase());
      setResult(data);
    } catch (e) {
      toast.error(
        String(
          (e as { response?: { data?: { message?: string } } }).response?.data?.message ??
            'Gagal memverifikasi',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-14">
        <h1 className="text-3xl font-extrabold tracking-tight">Verifikasi Sertifikat</h1>
        <p className="mt-2 text-sm text-[var(--fg-soft)]">
          Masukkan kode yang tercetak pada sertifikat (format LMS-XXXX-XXXX).
        </p>
        <div className="mt-8 max-w-md">
          <Label htmlFor="code">Kode sertifikat</Label>
          <div className="flex gap-2">
            <Input
              id="code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="LMS-7K3D-9WQX"
              className="font-mono"
            />
            <Button onClick={check} disabled={loading || !code}>
              {loading ? '...' : 'Verifikasi'}
            </Button>
          </div>
        </div>

        {result && (
          <div className="mt-8 max-w-lg">
            {result.valid ? (
              <ChartCard className="px-6 py-8">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-extrabold">
                    Sertifikat <span className="text-[var(--accent)]">SAH</span>
                  </h2>
                  <Stamp tone="terbit">Diverifikasi</Stamp>
                </div>
                <dl className="mt-4 space-y-2 font-mono text-xs">
                  <div className="flex gap-2">
                    <dt className="w-24 text-[var(--fg-soft)]">PEMEGANG</dt>
                    <dd>{result.holder?.name}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 text-[var(--fg-soft)]">EMAIL</dt>
                    <dd>{result.holder?.email}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 text-[var(--fg-soft)]">KURSUS</dt>
                    <dd>{result.course?.title}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 text-[var(--fg-soft)]">MENTOR</dt>
                    <dd>{result.mentor}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 text-[var(--fg-soft)]">TERBIT</dt>
                    <dd>
                      {result.issuedAt && new Date(result.issuedAt).toLocaleDateString('id-ID')}
                    </dd>
                  </div>
                </dl>
              </ChartCard>
            ) : (
              <ChartCard className="px-6 py-8">
                <Alert variant="destructive">
                  <AlertDescription>KODE TIDAK DITEMUKAN · Sertifikat tidak sah</AlertDescription>
                </Alert>
              </ChartCard>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

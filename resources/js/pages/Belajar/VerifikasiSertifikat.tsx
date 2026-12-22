import { useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';

import { Alert, AlertDescription } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';
import { Panel } from '../../components/ui/panel';
import { Stamp } from '../../components/ui/stamp';
import { formatTanggal } from '../../lib/utils';

/**
 * Port Verify.tsx lama ke Inertia: verifikasi sertifikat publik by code.
 * Header lama kini dari AppLayout default; hasil dari props handler
 * (`Belajar/VerifikasiSertifikat`), tanpa axios.
 */

interface Hasil {
    valid: boolean;
    code: string | null;
    holder_name: string | null;
    holder_email: string | null;
    course_title: string | null;
    mentor_name: string | null;
    issued_at: string | null;
}

function Baris({ label, nilai }: { label: string; nilai: string | null }) {
    return (
        <div className="flex gap-2">
            <dt className="w-24 shrink-0 text-[#556475]">{label}</dt>
            <dd>{nilai ?? '-'}</dd>
        </div>
    );
}

export default function VerifikasiSertifikat({
    kode,
    hasil,
    galat,
}: {
    kode: string;
    hasil: Hasil | null;
    galat: string | null;
}) {
    const form = useForm({ code: kode });

    const cek = (e: FormEvent) => {
        e.preventDefault();
        form.setData('code', form.data.code.trim().toUpperCase());
        form.get('/verifikasi-sertifikat', { preserveScroll: true });
    };

    return (
        <div className="mx-auto w-full max-w-6xl px-4 py-14">
            <h1 className="text-3xl font-extrabold tracking-tight">Verifikasi Sertifikat</h1>
            <p className="mt-2 text-sm text-[#556475]">
                Masukkan kode yang tercetak pada sertifikat (format LMS-XXXX-XXXX).
            </p>
            <form onSubmit={cek} className="mt-8 max-w-md">
                <Label htmlFor="code">Kode sertifikat</Label>
                <div className="mt-2 flex gap-2">
                    <Input
                        id="code"
                        name="code"
                        value={form.data.code}
                        onChange={(e) => form.setData('code', e.target.value)}
                        placeholder="LMS-7K3D-9WQX"
                        className="font-mono"
                    />
                    <Button type="submit" disabled={form.processing || !form.data.code.trim()}>
                        {form.processing ? '...' : 'Verifikasi'}
                    </Button>
                </div>
            </form>

            {galat && (
                <Alert variant="destructive" className="mt-8 max-w-lg">
                    <AlertDescription>{galat}</AlertDescription>
                </Alert>
            )}

            {hasil &&
                (hasil.valid ? (
                    <Panel className="mt-8 max-w-lg px-6 py-8">
                        <div className="flex items-center justify-between">
                            <h2 className="text-xl font-extrabold">
                                Sertifikat <span className="text-[#2f57ef]">SAH</span>
                            </h2>
                            <Stamp tone="terbit">Diverifikasi</Stamp>
                        </div>
                        <dl className="mt-4 space-y-2 font-mono text-xs">
                            <Baris label="PEMEGANG" nilai={hasil.holder_name} />
                            <Baris label="EMAIL" nilai={hasil.holder_email} />
                            <Baris label="KURSUS" nilai={hasil.course_title} />
                            <Baris label="MENTOR" nilai={hasil.mentor_name} />
                            <Baris label="TERBIT" nilai={hasil.issued_at ? formatTanggal(hasil.issued_at) : null} />
                        </dl>
                    </Panel>
                ) : (
                    <Panel className="mt-8 max-w-lg px-6 py-8">
                        <Alert variant="destructive">
                            <AlertDescription>KODE TIDAK DITEMUKAN · Sertifikat tidak sah</AlertDescription>
                        </Alert>
                    </Panel>
                ))}
        </div>
    );
}

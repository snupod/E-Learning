import { UploadCloud, X } from 'lucide-react';
import { useRef, useState } from 'react';

import { urlMedia } from '../../lib/unggah';
import { cn } from '../../lib/utils';
import { Label } from './input';

/**
 * Dropzone unggah media: area dashed dengan drag-over, chip berkas, pratinjau
 * gambar, dan galat inline. Strategi unggah diserahkan pemanggil (`unggah`)
 * karena tiap jenis media punya alur berbeda (image, thumbnail + complete, …).
 */
export function UnggahMedia({
    label,
    accept,
    value,
    onChange,
    unggah,
    onBerkas,
    hint,
    pratinjau = true,
}: {
    label: string;
    accept: string;
    value: string;
    onChange: (value: string) => void;
    /** Unggah satu berkas dan hasilkan nilai akhir yang disimpan lewat `onChange`. */
    unggah: (file: File) => Promise<string>;
    /** Dipanggil setelah unggah sukses, mis. untuk mengisi nama berkas. */
    onBerkas?: (file: File) => void;
    hint?: string;
    pratinjau?: boolean;
}) {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [dragOver, setDragOver] = useState(false);
    const [sibuk, setSibuk] = useState(false);
    const [galat, setGalat] = useState<string | null>(null);

    const proses = async (file: File | null | undefined) => {
        if (!file) return;
        setSibuk(true);
        setGalat(null);
        try {
            onChange(await unggah(file));
            onBerkas?.(file);
        } catch (error) {
            setGalat(error instanceof Error ? error.message : 'Gagal mengunggah berkas.');
        } finally {
            setSibuk(false);
            if (inputRef.current) inputRef.current.value = '';
        }
    };

    const sumber = urlMedia(value);

    return (
        <div>
            {label && <Label>{label}</Label>}
            <button
                type="button"
                disabled={sibuk}
                onClick={() => inputRef.current?.click()}
                onDragOver={(event) => {
                    event.preventDefault();
                    setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(event) => {
                    event.preventDefault();
                    setDragOver(false);
                    void proses(event.dataTransfer.files?.[0]);
                }}
                className={cn(
                    'flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-5 text-sm transition disabled:cursor-wait disabled:opacity-60',
                    dragOver
                        ? 'border-[#2f57ef] bg-[#2f57ef]/10 text-[#2443c8]'
                        : 'border-[#d4dced] text-[#556475] hover:border-[#2f57ef]',
                )}
            >
                <UploadCloud aria-hidden className="size-4" />
                {sibuk ? 'Mengunggah…' : label || 'Pilih berkas'}
            </button>
            <input
                ref={inputRef}
                type="file"
                accept={accept}
                className="hidden"
                onChange={(event) => void proses(event.target.files?.[0])}
            />

            {hint && <p className="mt-1 font-mono text-[10px] text-[#556475]">{hint}</p>}

            {value && (
                <div className="mt-2 flex items-center gap-2 rounded-lg border border-[#e6e3f1] bg-[#ebeffa]/50 px-3 py-2">
                    {pratinjau && (
                        <img
                            src={sumber}
                            alt=""
                            className="h-10 w-16 shrink-0 rounded border border-[#e6e3f1] object-cover"
                        />
                    )}
                    <span className="min-w-0 flex-1 truncate font-mono text-xs" title={value}>
                        {value}
                    </span>
                    <button
                        type="button"
                        aria-label="Hapus berkas"
                        title="Hapus berkas"
                        onClick={() => onChange('')}
                        className="grid h-6 w-6 shrink-0 place-items-center rounded text-rose-500 transition hover:bg-rose-500/10"
                    >
                        <X aria-hidden className="size-3.5" />
                    </button>
                </div>
            )}

            {galat && (
                <p role="alert" className="mt-2 text-xs font-semibold text-rose-600">
                    {galat}
                </p>
            )}
        </div>
    );
}

import { cn } from '../../lib/utils';
import { Input } from './input';

interface CurrencyInputProps {
    /** Nilai numerik murni (tanpa format) yang dikirim ke form. */
    value: number;
    onChange: (value: number) => void;
    id?: string;
    placeholder?: string;
    disabled?: boolean;
    className?: string;
}

/**
 * Port `CurrencyInput` dari apps/web/src/components/ui/CurrencyInput.tsx:
 * pemisah ribuan id-ID otomatis saat mengetik. Tampilan "Rp 150.000", nilai
 * yang diterima parent tetap number (150000).
 */
export function CurrencyInput({ value, onChange, id, placeholder, disabled, className }: CurrencyInputProps) {
    // 0 tetap tampil sebagai "0" (0 = kursus gratis) supaya mentor melihat
    // nilainya benar-benar terisi, bukan input yang terlihat kosong.
    const display = value > 0 ? new Intl.NumberFormat('id-ID').format(value) : value === 0 ? '0' : '';
    return (
        <div className="relative">
            <span
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm text-[#556475]"
            >
                Rp
            </span>
            <Input
                id={id}
                type="text"
                inputMode="numeric"
                value={display}
                disabled={disabled}
                placeholder={placeholder}
                onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '');
                    // Batasi ke aman untuk number JS & skema harga (maks 10 digit = Rp 9.999.999.999).
                    onChange(digits ? Math.min(Number(digits), 9999999999) : 0);
                }}
                className={cn('pl-10', className)}
            />
        </div>
    );
}

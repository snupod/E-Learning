import { useState, type ComponentProps } from 'react';
import { Eye, EyeOff } from 'lucide-react';

import { Input } from '../../components/ui/input';

/** Port `PasswordInput` lama (Auth.tsx): input sandi dengan tombol lihat/sembunyi. */
export function PasswordInput({ className = '', ...props }: Omit<ComponentProps<typeof Input>, 'type'>) {
    const [visible, setVisible] = useState(false);
    return (
        <div className="relative mt-1">
            <Input {...props} type={visible ? 'text' : 'password'} className={`pr-10 ${className}`} />
            <button
                type="button"
                onClick={() => setVisible((v) => !v)}
                aria-label={visible ? 'Sembunyikan kata sandi' : 'Perlihatkan kata sandi'}
                title={visible ? 'Sembunyikan kata sandi' : 'Perlihatkan kata sandi'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[#556475] transition hover:text-[#192335]"
            >
                {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
        </div>
    );
}

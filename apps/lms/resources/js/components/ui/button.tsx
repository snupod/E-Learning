import { forwardRef, type ButtonHTMLAttributes } from 'react';

import { cn } from '../../lib/utils';

/**
 * Port `Button` dari apps/web/src/components/ui/inputs.tsx (Textarea/Select
 * lama tidak diport di gelombang fondasi). Warna var(--*) lama diganti nilai
 * heks palet yang sama persis dari globals.css lama.
 */
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'violet' | 'ghost' | 'outline';
    size?: 'sm' | 'md' | 'lg';
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => (
        <button
            ref={ref}
            type={type}
            className={cn(
                'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-all active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50',
                size === 'sm' && 'h-9 px-4 text-[13px]',
                size === 'md' && 'h-11 px-5 text-sm',
                size === 'lg' && 'h-12 px-7 text-[15px]',
                variant === 'primary' &&
                    'bg-gradient-to-r from-[#2443c8] to-[#7c2e9d] text-white hover:shadow-[0_14px_32px_-18px_rgba(25,35,53,0.22)]',
                variant === 'violet' && 'bg-[#b966e7] text-white hover:brightness-95',
                variant === 'outline' &&
                    'border-2 border-[#d4dced] bg-transparent text-[#192335] hover:border-[#2f57ef] hover:text-[#2f57ef]',
                variant === 'ghost' && 'bg-transparent text-[#556475] hover:bg-[#ebeffa] hover:text-[#192335]',
                className,
            )}
            {...props}
        />
    ),
);
Button.displayName = 'Button';

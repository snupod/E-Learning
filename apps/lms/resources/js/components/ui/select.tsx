import { forwardRef, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';

import { cn } from '../../lib/utils';

/**
 * Port `Select` native dari apps/web/src/components/ui/inputs.tsx
 * (bukan Radix select.tsx lama — tanpa dependensi baru).
 * Warna var(--*) lama diganti nilai heks palet yang sama (gelombang fondasi).
 */
interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
    variant?: 'sm' | 'md';
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
    ({ className, variant = 'md', children, ...props }, ref) => (
        <div className={cn('relative min-w-0 w-full', className)}>
            <select
                ref={ref}
                className={cn(
                    'min-w-0 w-full cursor-pointer appearance-none rounded-lg border border-[#d4dced] bg-white font-medium text-[#192335] outline-none transition hover:border-[#2f57ef] focus:border-[#2f57ef] focus:ring-2 focus:ring-[#2f57ef]/40',
                    variant === 'sm' && 'h-11 pl-3 pr-8 text-base sm:h-9 sm:text-xs',
                    variant === 'md' && 'h-11 pl-3.5 pr-9 text-base sm:text-[15px]',
                )}
                {...props}
            >
                {children}
            </select>
            <ChevronDown
                aria-hidden
                className={cn(
                    'pointer-events-none absolute -translate-y-1/2 text-[#556475]',
                    variant === 'sm' ? 'top-1/2 right-2.5 h-3.5 w-3.5' : 'top-1/2 right-3 h-4 w-4',
                )}
            />
        </div>
    ),
);
Select.displayName = 'Select';

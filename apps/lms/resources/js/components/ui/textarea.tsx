import { forwardRef, type TextareaHTMLAttributes } from 'react';

import { cn } from '../../lib/utils';

/**
 * Port `Textarea` dari apps/web/src/components/ui/inputs.tsx.
 * Warna var(--*) lama diganti nilai heks palet yang sama (gelombang fondasi).
 */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
    ({ className, ...props }, ref) => (
        <textarea
            ref={ref}
            className={cn(
                'min-w-0 w-full rounded-lg border border-[#d4dced] bg-white p-3.5 text-base transition outline-none placeholder:text-[#556475] hover:border-[#2f57ef] focus:border-[#2f57ef] focus:ring-2 focus:ring-[#2f57ef]/40 sm:text-[15px]',
                className,
            )}
            {...props}
        />
    ),
);
Textarea.displayName = 'Textarea';

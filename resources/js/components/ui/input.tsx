import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';

import { cn } from '../../lib/utils';

/** Port `Input` dari apps/web/src/components/ui/inputs.tsx (palet var lama → heks sama). */
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
    ({ className, ...props }, ref) => (
        <input
            ref={ref}
            className={cn(
                'h-11 w-full min-w-0 rounded-lg border border-[#d4dced] bg-white px-3.5 text-base transition outline-none placeholder:text-[#556475] hover:border-[#2f57ef] focus:border-[#2f57ef] focus:ring-2 focus:ring-[#2f57ef]/40 sm:text-[15px]',
                className,
            )}
            {...props}
        />
    ),
);
Input.displayName = 'Input';

/** Port `Label` dari apps/web/src/components/ui/inputs.tsx. */
export function Label({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
    return (
        <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-bold tracking-wide text-[#556475] uppercase">
            {children}
        </label>
    );
}

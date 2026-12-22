import { forwardRef, type HTMLAttributes } from 'react';

import { cn } from '../../lib/utils';

/**
 * Port `Alert`/`AlertDescription` dari apps/web/src/components/ui/alert.tsx
 * (ala shadcn/ui) dengan palet heks repo ini.
 */
export const Alert = forwardRef<
    HTMLDivElement,
    HTMLAttributes<HTMLDivElement> & { variant?: 'default' | 'destructive' | 'success' }
>(({ className, variant = 'default', ...props }, ref) => (
    <div
        ref={ref}
        role="alert"
        className={cn(
            'relative w-full rounded-lg border px-4 py-3 text-sm [&>svg+div]:translate-y-[-3px] [&>svg]:absolute [&>svg]:top-4 [&>svg]:left-4 [&>svg~*]:pl-7',
            variant === 'default' && 'border-[#d4dced] bg-[#ebeffa] text-[#192335]',
            variant === 'destructive' && 'border-[#f4282d]/40 bg-[#f4282d]/10 text-[#f4282d]',
            variant === 'success' && 'border-[#2f57ef]/40 bg-[#2f57ef]/10 text-[#2443c8]',
            className,
        )}
        {...props}
    />
));
Alert.displayName = 'Alert';

export const AlertDescription = forwardRef<HTMLParagraphElement, HTMLAttributes<HTMLParagraphElement>>(
    ({ className, ...props }, ref) => (
        <div ref={ref} className={cn('text-sm leading-relaxed [&_p]:leading-relaxed', className)} {...props} />
    ),
);
AlertDescription.displayName = 'AlertDescription';

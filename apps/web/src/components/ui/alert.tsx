import { type HTMLAttributes, forwardRef } from 'react';
import { cn } from '../../lib/utils.js';

/** Alert ala shadcn/ui, disesuaikan dengan token tema aplikasi. */
export const Alert = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement> & { variant?: 'default' | 'destructive' | 'success' }
>(({ className, variant = 'default', ...props }, ref) => (
  <div
    ref={ref}
    role="alert"
    className={cn(
      'relative w-full rounded-lg border px-4 py-3 text-sm [&>svg+div]:translate-y-[-3px] [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4 [&>svg~*]:pl-7',
      variant === 'default' && 'border-[var(--line-strong)] bg-[var(--bg-soft)] text-[var(--fg)]',
      variant === 'destructive' &&
        'border-[var(--stamp)]/40 bg-[var(--stamp)]/10 text-[var(--stamp)]',
      variant === 'success' &&
        'border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[var(--accent-hard)]',
      className,
    )}
    {...props}
  />
));
Alert.displayName = 'Alert';

export const AlertDescription = forwardRef<
  HTMLParagraphElement,
  HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn('text-sm leading-relaxed [&_p]:leading-relaxed', className)}
    {...props}
  />
));
AlertDescription.displayName = 'AlertDescription';

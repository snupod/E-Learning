import {
  forwardRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
  type SelectHTMLAttributes,
} from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils.js';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'violet' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-all active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' && 'h-9 px-4 text-[13px]',
        size === 'md' && 'h-11 px-5 text-sm',
        size === 'lg' && 'h-12 px-7 text-[15px]',
        variant === 'primary' && 'btn-grad hover:shadow-[var(--shadow-lift)]',
        variant === 'violet' && 'bg-[var(--violet)] text-white hover:brightness-95',
        variant === 'outline' &&
          'border-2 border-[var(--line-strong)] bg-transparent text-[var(--fg)] hover:border-[var(--accent)] hover:text-[var(--accent)]',
        variant === 'ghost' &&
          'bg-transparent text-[var(--fg-soft)] hover:bg-[var(--bg-soft)] hover:text-[var(--fg)]',
        className,
      )}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'h-11 min-w-0 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--card)] px-3.5 text-base sm:text-[15px] outline-none transition placeholder:text-[var(--fg-soft)] hover:border-[var(--accent)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/40',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'min-w-0 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--card)] p-3.5 text-base sm:text-[15px] outline-none transition placeholder:text-[var(--fg-soft)] hover:border-[var(--accent)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/40',
      className,
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  variant?: 'sm' | 'md';
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, variant = 'md', children, ...props }, ref) => (
    <div className={cn('relative min-w-0 w-full', className)}>
      <select
        ref={ref}
        className={cn(
          'min-w-0 w-full cursor-pointer appearance-none rounded-lg border border-[var(--line-strong)] bg-[var(--card)] font-medium text-[var(--fg)] outline-none transition hover:border-[var(--accent)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/40',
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
          'pointer-events-none absolute -translate-y-1/2 text-[var(--fg-soft)]',
          variant === 'sm' ? 'right-2.5 top-1/2 h-3.5 w-3.5' : 'right-3 top-1/2 h-4 w-4',
        )}
      />
    </div>
  ),
);
Select.displayName = 'Select';

export function Label({ children, htmlFor }: { children: string; htmlFor?: string }) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1.5 block text-xs font-bold uppercase tracking-[0.08em] text-[var(--fg-soft)]"
    >
      {children}
    </label>
  );
}

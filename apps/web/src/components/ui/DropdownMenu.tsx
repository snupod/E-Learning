import type { ReactNode } from 'react';
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import { cn } from '../../lib/utils.js';

/** Primitif dropdown ala shadcn (dashboard-01) dengan warna tema aplikasi. */
export const DropdownMenu = DropdownMenuPrimitive.Root;
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

export function DropdownMenuContent({
  children,
  className,
  align = 'end',
  sideOffset = 8,
}: {
  children: ReactNode;
  className?: string;
  align?: 'start' | 'center' | 'end';
  sideOffset?: number;
}) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'z-50 min-w-56 overflow-hidden rounded-[12px] border border-[var(--line)] bg-[var(--card)] p-1.5 shadow-[var(--shadow-lift)]',
          className,
        )}
      >
        {children}
      </DropdownMenuPrimitive.Content>
    </DropdownMenuPrimitive.Portal>
  );
}

export function DropdownMenuLabel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <DropdownMenuPrimitive.Label className={cn('px-2 py-1.5', className)}>
      {children}
    </DropdownMenuPrimitive.Label>
  );
}

export function DropdownMenuSeparator() {
  return <DropdownMenuPrimitive.Separator className="-mx-1.5 my-1.5 h-px bg-[var(--line)]" />;
}

export function DropdownMenuItem({
  children,
  className,
  onSelect,
  disabled,
}: {
  children: ReactNode;
  className?: string;
  onSelect?: () => void;
  disabled?: boolean;
}) {
  return (
    <DropdownMenuPrimitive.Item
      onSelect={onSelect}
      disabled={disabled}
      className={cn(
        'flex cursor-pointer select-none items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium outline-none transition',
        'focus:bg-[var(--bg-soft)] focus:text-[var(--accent)] data-[highlighted]:bg-[var(--bg-soft)] data-[highlighted]:text-[var(--accent)]',
        '[&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0',
        disabled && 'pointer-events-none opacity-50',
        className,
      )}
    >
      {children}
    </DropdownMenuPrimitive.Item>
  );
}

import type { ReactNode } from 'react';
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';

import { cn } from '../../lib/utils';

/**
 * Port apps/web/src/components/ui/DropdownMenu.tsx (shell lama memang memakai
 * Radix, jadi dependensi ini dipertahankan). Warna var(--*) lama → heks sama.
 */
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
                    'z-50 min-w-56 overflow-hidden rounded-[12px] border border-[#e6e3f1] bg-white p-1.5 shadow-[0_14px_32px_-18px_rgba(25,35,53,0.22)]',
                    className,
                )}
            >
                {children}
            </DropdownMenuPrimitive.Content>
        </DropdownMenuPrimitive.Portal>
    );
}

export function DropdownMenuLabel({ children, className }: { children: ReactNode; className?: string }) {
    return (
        <DropdownMenuPrimitive.Label className={cn('px-2 py-1.5', className)}>{children}</DropdownMenuPrimitive.Label>
    );
}

export function DropdownMenuSeparator() {
    return <DropdownMenuPrimitive.Separator className="-mx-1.5 my-1.5 h-px bg-[#e6e3f1]" />;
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
                'flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium transition outline-none select-none focus:bg-[#ebeffa] focus:text-[#2f57ef] data-[highlighted]:bg-[#ebeffa] data-[highlighted]:text-[#2f57ef]',
                '[&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0',
                disabled && 'pointer-events-none opacity-50',
                className,
            )}
        >
            {children}
        </DropdownMenuPrimitive.Item>
    );
}

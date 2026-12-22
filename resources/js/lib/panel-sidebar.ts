import { useEffect, useState } from 'react';

/**
 * Port `sidebar-store.ts` lama: state collapse sidebar panel dipakai bersama
 * oleh sidebar dan header konten, disimpan di localStorage.
 *
 * Nilai awal selalu `false` (sama di server & klien saat hidrasi); localStorage
 * dibaca setelah mount agar SSR tidak menghasilkan markup berbeda.
 */
const KEY = 'lms-panel-sidebar-collapsed';

let collapsed = false;
let loaded = false;
const listeners = new Set<() => void>();

function emit(): void {
    for (const listener of listeners) listener();
}

function muat(): void {
    if (loaded || typeof window === 'undefined') return;
    loaded = true;
    try {
        collapsed = window.localStorage.getItem(KEY) === '1';
    } catch {
        // Abaikan — mode privat / storage penuh.
    }
    emit();
}

export function setPanelSidebar(value: boolean): void {
    collapsed = value;
    loaded = true;
    try {
        window.localStorage.setItem(KEY, value ? '1' : '0');
    } catch {
        // Abaikan — mode privat / storage penuh.
    }
    emit();
}

export function togglePanelSidebar(): void {
    setPanelSidebar(!collapsed);
}

export function usePanelSidebarCollapsed(): boolean {
    const [value, setValue] = useState(collapsed);
    useEffect(() => {
        const listener = () => setValue(collapsed);
        listeners.add(listener);
        muat();
        listener();
        return () => {
            listeners.delete(listener);
        };
    }, []);
    return value;
}

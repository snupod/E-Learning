import { useSyncExternalStore } from 'react';

/** State collapse sidebar panel (ala sidebar-07) — dipakai sidebar & header konten. */
const KEY = 'medcert-sidebar-collapsed';
const listeners = new Set<() => void>();
let collapsed = typeof window !== 'undefined' && localStorage.getItem(KEY) === '1';

function emit() {
  for (const l of listeners) l();
}

export function setSidebarCollapsed(v: boolean) {
  collapsed = v;
  try {
    localStorage.setItem(KEY, v ? '1' : '0');
  } catch {
    /* abaikan — mode privat / storage penuh */
  }
  emit();
}

export function toggleSidebar() {
  setSidebarCollapsed(!collapsed);
}

export function useSidebarCollapsed(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => collapsed,
    () => collapsed,
  );
}

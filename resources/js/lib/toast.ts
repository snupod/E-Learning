export type ToastVariant = 'default' | 'destructive' | 'success';

export interface ToastItem {
    id: string;
    message: string;
    variant: ToastVariant;
    duration: number;
}

type Listener = (items: ToastItem[]) => void;

let items: ToastItem[] = [];
const listeners = new Set<Listener>();
let seq = 0;

function emit() {
    for (const l of listeners) l(items);
}

export function subscribeToast(listener: Listener): () => void {
    listeners.add(listener);
    listener(items);
    return () => listeners.delete(listener);
}

function push(message: string, variant: ToastVariant = 'default', duration = 4000) {
    const id = `t_${++seq}_${Date.now()}`;
    const item: ToastItem = { id, message, variant, duration };
    items = [...items, item];
    emit();
    if (duration > 0) {
        setTimeout(() => dismissToast(id), duration);
    }
    return id;
}

export function dismissToast(id: string) {
    const next = items.filter((t) => t.id !== id);
    if (next.length === items.length) return;
    items = next;
    emit();
}

/** Port `toast` dari apps/web/src/lib/toast.ts (pub/sub sederhana tanpa dependensi). */
export const toast = Object.assign(
    (message: string, variant: ToastVariant = 'default', duration?: number) => push(message, variant, duration),
    {
        success: (message: string, duration?: number) => push(message, 'success', duration),
        error: (message: string, duration?: number) => push(message, 'destructive', duration),
        info: (message: string, duration?: number) => push(message, 'default', duration),
    },
);

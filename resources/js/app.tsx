import '../css/app.css';

import { createInertiaApp, router, type ResolvedComponent } from '@inertiajs/react';

import AppLayout from './Layouts/AppLayout';
import type { PageProps } from './types';

void createInertiaApp<PageProps>({
    serverHead: true,
    progress: {
        color: '#F53003',
    },
    // Layout default (Inertia v3, persistent): halaman tanpa properti
    // `layout` sendiri dibungkus AppLayout. Halaman auth menimpa dengan
    // `Page.layout = AuthLayout` — resolve tidak menimpa yang sudah ada.
    resolve: async (name) => {
        const pages = import.meta.glob<{ default: ResolvedComponent }>('./pages/**/*.tsx');
        const page = await pages[`./pages/${name}.tsx`]?.();
        if (!page) {
            throw new Error(`Page not found: ${name}`);
        }
        if (!page.default.layout) {
            page.default.layout = AppLayout;
        }
        return page.default;
    },
});

if (import.meta.env.DEV && typeof document !== 'undefined') {
    document.addEventListener('laravel:restarted', (event) => {
        event.preventDefault();
        router.reload();
    });
}

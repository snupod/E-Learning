import { usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { DashboardSidebar, PanelHeader } from '../components/DashboardSidebar';
import { FlashBanner } from '../components/FlashBanner';
import { ConfirmHost } from '../components/ui/confirm-dialog';
import { Toaster } from '../components/ui/toaster';
import { itemAktif, labelAktifFallback, navPanel } from '../lib/panel-nav';
import type { PageProps } from '../types';

/**
 * Shell halaman pasca-login: sidebar panel + header konten, meniru susunan
 * `DashboardSidebar`/`PanelHeader` aplikasi lama. Halaman memakai layout ini
 * lewat `Page.layout = PanelLayout` (menggantikan AppLayout publik).
 * Menu dan item aktif diturunkan dari peran pengguna dan URL saat ini.
 */
export default function PanelLayout({ children }: { children: ReactNode }) {
    const { props, url } = usePage<PageProps>();
    const { caption, items } = navPanel(props.auth.user?.role);
    const aktif = itemAktif(items, url);
    const activeLabel = aktif?.label ?? labelAktifFallback(url) ?? '';

    return (
        <div className="flex min-h-screen flex-col bg-[#f5f7fa] text-[#192335] lg:flex-row">
            <ConfirmHost />
            <Toaster />
            <DashboardSidebar caption={caption} items={items} activeKey={aktif?.key ?? ''} />
            <div className="min-w-0 flex-1">
                <PanelHeader caption={caption} activeLabel={activeLabel} />
                <FlashBanner />
                {children}
            </div>
        </div>
    );
}

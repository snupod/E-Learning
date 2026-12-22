import DOMPurify from 'dompurify';
import { useMemo } from 'react';

import { Panel } from '../../components/ui/panel';
import { cn, formatTanggal } from '../../lib/utils';

interface Halaman {
    id: string;
    slug: string;
    title: string;
    content: string;
    updated_at: string | null;
}

const KONFIG_SANITASI = {
    ALLOWED_TAGS: [
        'a',
        'b',
        'blockquote',
        'br',
        'code',
        'div',
        'em',
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'hr',
        'i',
        'img',
        'li',
        'ol',
        'p',
        'pre',
        's',
        'small',
        'span',
        'strong',
        'sub',
        'sup',
        'table',
        'tbody',
        'td',
        'th',
        'thead',
        'tr',
        'u',
        'ul',
    ],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'colspan', 'rowspan'],
    ALLOW_DATA_ATTR: false,
};

/** Sanitasi konten HTML halaman situs (allowlist tag/atribut aman umum). */
function bersihkan(html: string): string {
    return DOMPurify.sanitize(html, KONFIG_SANITASI);
}

/** Port SitePageView lama: judul + konten HTML halaman situs dari props Inertia. */
export default function SitePage({ halaman }: { halaman: Halaman }) {
    const content = useMemo(() => bersihkan(halaman.content), [halaman.content]);
    /* Hanya Tentang Kami yang full width; Privasi & Ketentuan tetap sempit agar nyaman dibaca. */
    const full = halaman.slug === 'tentang-kami';

    return (
        <main className={cn('py-10', full ? 'w-full px-4 sm:px-6 md:px-8' : 'mx-auto max-w-4xl px-4 xl:px-6')}>
            <Panel className="px-6 py-8 sm:px-8">
                <h1 className="text-3xl font-extrabold tracking-tight">{halaman.title}</h1>
                {halaman.updated_at && (
                    <p className="mt-2 font-mono text-[11px] tracking-widest text-[#556475] uppercase">
                        Diperbarui: {formatTanggal(halaman.updated_at)}
                    </p>
                )}
                <div
                    className="mt-6 [&_a]:text-[#2f57ef] [&_a]:underline [&_blockquote]:mt-3 [&_blockquote]:border-l-4 [&_blockquote]:border-[#d4dced] [&_blockquote]:pl-4 [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mt-5 [&_h3]:text-lg [&_h3]:font-bold [&_li]:mt-1 [&_ol]:mt-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-3 [&_p]:leading-relaxed [&_pre]:mt-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-[#ebeffa] [&_pre]:p-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5"
                    dangerouslySetInnerHTML={{ __html: content }}
                />
            </Panel>
        </main>
    );
}

import { Link, useForm } from '@inertiajs/react';
import DOMPurify from 'dompurify';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { ArrowLeft, ExternalLink, Save } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { Textarea } from '../../components/ui/textarea';
import { UnggahMedia } from '../../components/ui/unggah-media';
import { toast } from '../../lib/toast';
import { unggahBerkas, urlMedia } from '../../lib/unggah';
import { cn, slugify } from '../../lib/utils';
import type { ArticleSummary } from '../Public/Blog';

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

/**
 * Port AdminArticleEditor lama ke props Inertia + tiptap.
 * Toolbar dan unggah gambar mengikuti RichEditor lama (gambar lewat presign
 * modul media, disisipkan sebagai `/api/media/raw/image/<file>`).
 */

interface ArtikelEditorProps {
    article: ArticleSummary | null;
}

export default function ArtikelEditor({ article }: ArtikelEditorProps) {
    const isNew = article === null;
    const form = useForm({
        title: article?.title ?? '',
        excerpt: article?.excerpt ?? '',
        content: article?.content ?? '',
        cover_url: article?.coverUrl ?? '',
        status: article?.status ?? 'draft',
    });

    const autoSlug = slugify(form.data.title);
    const currentSlug = article?.slug || autoSlug;

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (isNew) form.post('/admin/artikel');
        else form.patch(`/admin/artikel/${article.id}`);
    };

    return (
        <main className="mx-auto w-full max-w-7xl px-4 py-8 xl:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e6e3f1] pb-4">
                <div className="min-w-0">
                    <Link
                        href="/admin/artikel"
                        className="inline-flex items-center gap-1 font-mono text-[11px] tracking-widest text-[#556475] uppercase hover:text-[#2f57ef]"
                    >
                        <ArrowLeft className="size-3.5" /> Daftar Artikel
                    </Link>
                    <h1 className="mt-1 truncate text-xl font-extrabold tracking-tight">
                        {isNew ? 'Tulis Artikel Baru' : form.data.title || 'Edit Artikel'}
                    </h1>
                    <p className="font-mono text-[10px] break-all text-[#556475]">
                        Slug otomatis: /artikel/{currentSlug || '...'}
                    </p>
                    {!isNew && autoSlug !== article.slug && form.data.title.trim() && (
                        <p className="mt-1 font-mono text-[10px] text-amber-600">
                            Slug akan diperbarui mengikuti judul saat disimpan.
                        </p>
                    )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {!isNew && (
                        <a
                            href={`/artikel/${article.slug}${article.status !== 'published' ? '?preview=1' : ''}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#d4dced] px-4 text-sm font-semibold hover:border-[#2f57ef] hover:text-[#2f57ef]"
                        >
                            <ExternalLink className="size-4" />{' '}
                            {article.status === 'published' ? 'Lihat Publik' : 'Pratinjau'}
                        </a>
                    )}
                    <Button onClick={submit} disabled={form.processing || !form.data.title.trim()}>
                        <Save className="size-4" /> {form.processing ? 'Menyimpan…' : 'Simpan'}
                    </Button>
                </div>
            </div>

            <form onSubmit={submit} className="grid min-h-0 grid-cols-1 gap-0 lg:grid-cols-2">
                <div className="border-b border-[#e6e3f1] p-4 lg:border-r lg:p-6">
                    <div className="space-y-4">
                        <div>
                            <Label htmlFor="a-title">Judul</Label>
                            <Input
                                id="a-title"
                                value={form.data.title}
                                onChange={(e) => form.setData('title', e.target.value)}
                                placeholder="Judul artikel"
                            />
                            {form.errors.title && <p className="mt-1 text-xs text-rose-600">{form.errors.title}</p>}
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <Label htmlFor="a-status">Status</Label>
                                <Select
                                    id="a-status"
                                    value={form.data.status}
                                    onChange={(e) => form.setData('status', e.target.value)}
                                >
                                    <option value="draft">Draft</option>
                                    <option value="published">Published</option>
                                </Select>
                                {form.errors.status && (
                                    <p className="mt-1 text-xs text-rose-600">{form.errors.status}</p>
                                )}
                            </div>
                            <div>
                                <Label htmlFor="a-cover">Gambar Sampul (opsional)</Label>
                                <Input
                                    id="a-cover"
                                    value={form.data.cover_url}
                                    onChange={(e) => form.setData('cover_url', e.target.value)}
                                    placeholder="https://… atau kunci media"
                                />
                                <div className="mt-2">
                                    <UnggahMedia
                                        label="Unggah gambar sampul"
                                        accept="image/jpeg,image/png,image/webp,image/gif"
                                        value={form.data.cover_url}
                                        onChange={(value) => form.setData('cover_url', value ? urlMedia(value) : '')}
                                        unggah={(file) => unggahBerkas('image', file)}
                                        hint="JPG/PNG/WEBP/GIF · maks 5 MB"
                                        pratinjau={false}
                                    />
                                </div>
                                {form.errors.cover_url && (
                                    <p className="mt-1 text-xs text-rose-600">{form.errors.cover_url}</p>
                                )}
                            </div>
                        </div>
                        <div>
                            <Label htmlFor="a-excerpt">Ringkasan (excerpt)</Label>
                            <Textarea
                                id="a-excerpt"
                                value={form.data.excerpt}
                                onChange={(e) => form.setData('excerpt', e.target.value)}
                                rows={2}
                                placeholder="Ringkasan singkat artikel (opsional)"
                            />
                            {form.errors.excerpt && <p className="mt-1 text-xs text-rose-600">{form.errors.excerpt}</p>}
                        </div>
                        <div>
                            <Label>Konten</Label>
                            <RichEditorLite value={form.data.content} onChange={(v) => form.setData('content', v)} />
                            {form.errors.content && <p className="mt-1 text-xs text-rose-600">{form.errors.content}</p>}
                        </div>
                    </div>
                </div>

                <div className="bg-[#ebeffa]/40 p-4 lg:p-6">
                    <p className="mb-3 font-mono text-[10px] font-bold tracking-[0.18em] text-[#556475] uppercase">
                        Pratinjau Hasil
                    </p>
                    <div className="overflow-hidden rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
                        {form.data.cover_url && (
                            <img
                                src={form.data.cover_url}
                                alt={form.data.title || 'Sampul'}
                                className="aspect-[21/9] w-full object-cover"
                            />
                        )}
                        <div className="px-5 py-6 sm:px-7">
                            <p className="font-mono text-[10px] tracking-widest text-[#556475] uppercase">
                                {form.data.status === 'published'
                                    ? 'Akan tampil sebagai: Published'
                                    : 'Status: Draft (pratinjau)'}
                            </p>
                            <h2 className="mt-2 text-2xl font-extrabold tracking-tight">
                                {form.data.title || 'Judul artikel akan tampil di sini'}
                            </h2>
                            {form.data.excerpt && (
                                <p className="mt-3 text-sm leading-relaxed text-[#556475]">{form.data.excerpt}</p>
                            )}
                            {form.data.content ? (
                                <div
                                    className="article-html mt-5"
                                    dangerouslySetInnerHTML={{
                                        __html: DOMPurify.sanitize(form.data.content, KONFIG_SANITASI),
                                    }}
                                />
                            ) : (
                                <p className="mt-5 text-sm text-[#556475] italic">
                                    Mulai menulis konten untuk melihat pratinjau…
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </form>
        </main>
    );
}

interface ToolBtnProps {
    onClick: () => void;
    active?: boolean;
    disabled?: boolean;
    title: string;
    children: ReactNode;
}

function ToolBtn({ onClick, active, disabled, title, children }: ToolBtnProps) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            title={title}
            aria-label={title}
            className={cn(
                'grid h-8 min-w-8 place-items-center rounded-md border px-1.5 text-xs font-bold transition',
                active
                    ? 'border-[#2f57ef] bg-[#2f57ef]/10 text-[#2f57ef]'
                    : 'border-transparent text-[#556475] hover:border-[#d4dced] hover:text-[#2f57ef]',
                disabled && 'cursor-not-allowed opacity-40',
            )}
        >
            {children}
        </button>
    );
}

const DIVIDER = <span aria-hidden className="mx-1 h-5 w-px bg-[#d4dced]" />;

/** Editor tiptap ringkas: starter-kit (termasuk link/underline) + image, dengan unggah gambar lewat API media seperti RichEditor lama. */
function RichEditorLite({ value, onChange }: { value: string; onChange: (html: string) => void }) {
    const [, setTick] = useState(0);
    const [sourceMode, setSourceMode] = useState(false);
    const [sibuk, setSibuk] = useState(false);
    const [galat, setGalat] = useState<string | null>(null);
    const imgInput = useRef<HTMLInputElement | null>(null);

    const editor: Editor | null = useEditor({
        extensions: [
            StarterKit.configure({
                heading: { levels: [2, 3] },
                link: { openOnClick: false, HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } },
            }),
            Image.configure({ HTMLAttributes: { alt: 'gambar artikel' } }),
        ],
        content: value || '',
        onUpdate: ({ editor: ed }) => onChange(ed.isEmpty ? '' : ed.getHTML()),
        onTransaction: () => setTick((t) => t + 1),
        editorProps: {
            attributes: {
                class: 'article-html min-h-[180px] rounded-lg border border-[#e6e3f1] bg-white p-3 text-sm outline-none focus:border-[#2f57ef]',
            },
        },
    });

    useEffect(() => {
        if (editor && value !== editor.getHTML()) editor.commands.setContent(value || '');
    }, [value, editor]);

    if (!editor) return null;
    const chain = () => editor.chain().focus();

    const setLink = () => {
        const current = editor.getAttributes('link').href as string | undefined;
        const url = window.prompt('Alamat tautan (https://…):', current ?? 'https://');
        if (url === null) return;
        if (url.trim() === '') {
            chain().unsetLink().run();
            return;
        }
        chain().setLink({ href: url.trim() }).run();
    };

    const unggahGambar = async (file: File) => {
        setSibuk(true);
        setGalat(null);
        try {
            const key = await unggahBerkas('image', file);
            chain()
                .setImage({ src: urlMedia(key), alt: file.name })
                .run();
        } catch (error) {
            const pesan = error instanceof Error ? error.message : 'Gagal mengunggah gambar.';
            setGalat(pesan);
            toast.error(pesan);
        } finally {
            setSibuk(false);
            if (imgInput.current) imgInput.current.value = '';
        }
    };

    return (
        <div className="space-y-1">
            <fieldset
                disabled={sibuk}
                className="flex flex-wrap items-center gap-0.5 rounded-lg border border-[#e6e3f1] bg-[#ebeffa]/60 p-1"
            >
                <ToolBtn onClick={() => chain().toggleBold().run()} active={editor.isActive('bold')} title="Tebal">
                    <b>B</b>
                </ToolBtn>
                <ToolBtn onClick={() => chain().toggleItalic().run()} active={editor.isActive('italic')} title="Miring">
                    <i>I</i>
                </ToolBtn>
                <ToolBtn
                    onClick={() => chain().toggleUnderline().run()}
                    active={editor.isActive('underline')}
                    title="Garis bawah"
                >
                    <u>U</u>
                </ToolBtn>
                <ToolBtn onClick={() => chain().toggleStrike().run()} active={editor.isActive('strike')} title="Coret">
                    <s>S</s>
                </ToolBtn>
                {DIVIDER}
                <ToolBtn
                    onClick={() => chain().toggleHeading({ level: 2 }).run()}
                    active={editor.isActive('heading', { level: 2 })}
                    title="Judul besar"
                >
                    H2
                </ToolBtn>
                <ToolBtn
                    onClick={() => chain().toggleHeading({ level: 3 }).run()}
                    active={editor.isActive('heading', { level: 3 })}
                    title="Judul kecil"
                >
                    H3
                </ToolBtn>
                {DIVIDER}
                <ToolBtn
                    onClick={() => chain().toggleBulletList().run()}
                    active={editor.isActive('bulletList')}
                    title="Daftar butir"
                >
                    •≡
                </ToolBtn>
                <ToolBtn
                    onClick={() => chain().toggleOrderedList().run()}
                    active={editor.isActive('orderedList')}
                    title="Daftar bernomor"
                >
                    1≡
                </ToolBtn>
                <ToolBtn
                    onClick={() => chain().toggleBlockquote().run()}
                    active={editor.isActive('blockquote')}
                    title="Kutipan"
                >
                    ❝
                </ToolBtn>
                <ToolBtn
                    onClick={() => chain().toggleCodeBlock().run()}
                    active={editor.isActive('codeBlock')}
                    title="Kode"
                >
                    {'</>'}
                </ToolBtn>
                {DIVIDER}
                <ToolBtn onClick={setLink} active={editor.isActive('link')} title="Tautan">
                    🔗
                </ToolBtn>
                <ToolBtn onClick={() => imgInput.current?.click()} title="Unggah gambar">
                    {sibuk ? '…' : '🖼️'}
                </ToolBtn>
                <input
                    ref={imgInput}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void unggahGambar(file);
                    }}
                />
                {DIVIDER}
                <ToolBtn onClick={() => chain().undo().run()} disabled={!editor.can().undo()} title="Urungkan">
                    ↶
                </ToolBtn>
                <ToolBtn onClick={() => chain().redo().run()} disabled={!editor.can().redo()} title="Ulangi">
                    ↷
                </ToolBtn>
                {DIVIDER}
                <ToolBtn
                    onClick={() => setSourceMode((v) => !v)}
                    active={sourceMode}
                    title={sourceMode ? 'Kembali ke mode visual' : 'Edit HTML langsung'}
                >
                    HTML
                </ToolBtn>
            </fieldset>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[10px] text-[#556475]">GAMBAR: JPG/PNG/WEBP/GIF · MAKS 5 MB</p>
                {galat && (
                    <p role="alert" className="font-mono text-[10px] font-bold text-rose-600">
                        {galat}
                    </p>
                )}
            </div>
            {sourceMode ? (
                <textarea
                    aria-label="Sumber HTML"
                    spellCheck={false}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    onBlur={() => editor.commands.setContent(value || '')}
                    className="min-h-[180px] w-full rounded-lg border border-[#e6e3f1] bg-white p-3 font-mono text-xs leading-relaxed outline-none focus:border-[#2f57ef]"
                />
            ) : (
                <EditorContent editor={editor} />
            )}
        </div>
    );
}

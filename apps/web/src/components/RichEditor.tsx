import { useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Underline from '@tiptap/extension-underline';
import { api, presignUpload } from '../lib/api.js';
import { errMsg } from '../lib/utils.js';
import { cn } from '../lib/utils.js';
import { toast } from '../lib/toast.js';

interface ToolBtnProps {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: React.ReactNode;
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
          ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent-hard)]'
          : 'border-transparent text-[var(--fg-soft)] hover:border-[var(--line-strong)] hover:text-[var(--accent)]',
        disabled && 'cursor-not-allowed opacity-40',
      )}
    >
      {children}
    </button>
  );
}

const DIVIDER = <span aria-hidden className="mx-1 h-5 w-px bg-[var(--line-strong)]" />;

export function RichEditor({
  value,
  onChange,
  disabled = false,
  fill = false,
}: {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  /** true: editor mengisi tinggi kontainer (flex) dan konten bisa di-scroll. */
  fill?: boolean;
}) {
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [sourceMode, setSourceMode] = useState(false);
  const imgInput = useRef<HTMLInputElement>(null);

  const editor: Editor | null = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Underline,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      }),
      Image.configure({ HTMLAttributes: { alt: 'gambar artikel' } }),
    ],
    content: value || '',
    editable: !disabled,
    onUpdate: ({ editor: ed }) => onChange(ed.isEmpty ? '' : ed.getHTML()),
    onTransaction: () => setTick((t) => t + 1),
    editorProps: {
      attributes: {
        class: cn(
          'article-html min-h-[180px] rounded-lg border border-[var(--line)] bg-[var(--card)] p-3 text-sm outline-none focus:border-[var(--accent)]',
          fill && 'h-full overflow-y-auto',
        ),
      },
    },
  });

  useEffect(() => {
    if (editor) editor.setEditable(!disabled);
  }, [disabled, editor]);

  useEffect(() => {
    if (editor && value !== editor.getHTML()) editor.commands.setContent(value || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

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

  const uploadImage = async (file: File) => {
    setBusy(true);
    try {
      const presign = await presignUpload({
        kind: 'image',
        filename: file.name,
        contentType: file.type,
        size: file.size,
      });
      await api.put(presign.url, file, { headers: { 'Content-Type': file.type } });
      chain()
        .setImage({ src: `/api/media/raw/${presign.key}` })
        .run();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
      if (imgInput.current) imgInput.current.value = '';
    }
  };

  return (
    <div className={cn('space-y-1', fill && 'flex h-full flex-col')}>
      <div className="flex flex-wrap items-center gap-0.5 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]/60 p-1">
        <ToolBtn
          onClick={() => chain().toggleBold().run()}
          active={editor.isActive('bold')}
          disabled={disabled || busy}
          title="Tebal"
        >
          <b>B</b>
        </ToolBtn>
        <ToolBtn
          onClick={() => chain().toggleItalic().run()}
          active={editor.isActive('italic')}
          disabled={disabled || busy}
          title="Miring"
        >
          <i>I</i>
        </ToolBtn>
        <ToolBtn
          onClick={() => chain().toggleUnderline().run()}
          active={editor.isActive('underline')}
          disabled={disabled || busy}
          title="Garis bawah"
        >
          <u>U</u>
        </ToolBtn>
        <ToolBtn
          onClick={() => chain().toggleStrike().run()}
          active={editor.isActive('strike')}
          disabled={disabled || busy}
          title="Coret"
        >
          <s>S</s>
        </ToolBtn>
        {DIVIDER}
        <ToolBtn
          onClick={() => chain().toggleHeading({ level: 2 }).run()}
          active={editor.isActive('heading', { level: 2 })}
          disabled={disabled || busy}
          title="Judul besar"
        >
          H2
        </ToolBtn>
        <ToolBtn
          onClick={() => chain().toggleHeading({ level: 3 }).run()}
          active={editor.isActive('heading', { level: 3 })}
          disabled={disabled || busy}
          title="Judul kecil"
        >
          H3
        </ToolBtn>
        {DIVIDER}
        <ToolBtn
          onClick={() => chain().toggleBulletList().run()}
          active={editor.isActive('bulletList')}
          disabled={disabled || busy}
          title="Daftar butir"
        >
          •≡
        </ToolBtn>
        <ToolBtn
          onClick={() => chain().toggleOrderedList().run()}
          active={editor.isActive('orderedList')}
          disabled={disabled || busy}
          title="Daftar bernomor"
        >
          1≡
        </ToolBtn>
        <ToolBtn
          onClick={() => chain().toggleBlockquote().run()}
          active={editor.isActive('blockquote')}
          disabled={disabled || busy}
          title="Kutipan"
        >
          ❝
        </ToolBtn>
        <ToolBtn
          onClick={() => chain().toggleCodeBlock().run()}
          active={editor.isActive('codeBlock')}
          disabled={disabled || busy}
          title="Kode"
        >
          {'</>'}
        </ToolBtn>
        {DIVIDER}
        <ToolBtn
          onClick={setLink}
          active={editor.isActive('link')}
          disabled={disabled || busy}
          title="Tautan"
        >
          🔗
        </ToolBtn>
        <ToolBtn
          onClick={() => imgInput.current?.click()}
          disabled={disabled || busy}
          title="Unggah gambar"
        >
          {busy ? '…' : '🖼️'}
        </ToolBtn>
        {DIVIDER}
        <ToolBtn
          onClick={() => chain().undo().run()}
          disabled={disabled || busy || !editor.can().undo()}
          title="Urungkan"
        >
          ↶
        </ToolBtn>
        <ToolBtn
          onClick={() => chain().redo().run()}
          disabled={disabled || busy || !editor.can().redo()}
          title="Ulangi"
        >
          ↷
        </ToolBtn>
        {DIVIDER}
        <ToolBtn
          onClick={() => setSourceMode((v) => !v)}
          active={sourceMode}
          disabled={disabled || busy}
          title={sourceMode ? 'Kembali ke mode visual' : 'Edit HTML langsung'}
        >
          HTML
        </ToolBtn>
        <input
          ref={imgInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void uploadImage(f);
          }}
        />
      </div>
      {sourceMode ? (
        <textarea
          aria-label="Sumber HTML"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => editor.commands.setContent(value || '')}
          disabled={disabled}
          className="min-h-[180px] w-full rounded-lg border border-[var(--line)] bg-[var(--card)] p-3 font-mono text-xs leading-relaxed outline-none focus:border-[var(--accent)]"
        />
      ) : (
        <EditorContent editor={editor} />
      )}
      <div className="flex justify-end gap-3">
        <p className="font-mono text-[10px] text-[var(--fg-soft)]">
          GAMBAR: JPG/PNG/WEBP/GIF · MAKS 5 MB
        </p>
      </div>
    </div>
  );
}

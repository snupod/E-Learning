import { sanitizeHtml } from '../lib/sanitize.js';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink, Save } from 'lucide-react';
import { DashboardSidebar, PanelHeader } from '../components/DashboardSidebar.js';
import { ChartCard } from '../components/ui/ChartCard.js';
import { Button, Input, Label, Select, Textarea } from '../components/ui/inputs.js';
import { RichEditor } from '../components/RichEditor.js';
import {
  adminCreateArticle,
  adminGetArticle,
  adminUpdateArticle,
  api,
  presignUpload,
} from '../lib/api.js';
import { cn, errMsg } from '../lib/utils.js';
import { toast } from '../lib/toast.js';

function slugifyClient(v: string) {
  return v
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')
    .slice(0, 120);
}

export function AdminArticleEditor() {
  const { id } = useParams();
  const isNew = !id || id === 'baru';
  const navigate = useNavigate();
  const qc = useQueryClient();

  const article = useQuery({
    queryKey: ['admin-article', id],
    queryFn: () => adminGetArticle(id!),
    enabled: !isNew && !!id,
  });

  const [title, setTitle] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [status, setStatus] = useState<'draft' | 'published'>('draft');
  const [content, setContent] = useState('');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);

  useEffect(() => {
    if (isNew) {
      if (loadedId !== 'new') {
        setLoadedId('new');
        setTitle('');
        setExcerpt('');
        setCoverUrl('');
        setStatus('draft');
        setContent('');
      }
      return;
    }
    if (article.data && loadedId !== article.data.id) {
      const a = article.data;
      setLoadedId(a.id);
      setTitle(a.title);
      setExcerpt(a.excerpt || '');
      setCoverUrl(a.coverUrl || '');
      setStatus(a.status);
      setContent(a.content || '');
    }
  }, [isNew, article.data, loadedId]);

  const autoSlug = slugifyClient(title);
  const currentSlug = article.data?.slug || autoSlug;

  const uploadCover = async (file?: File) => {
    if (!file) return;
    setUploadingCover(true);
    try {
      const presign = await presignUpload({
        kind: 'image',
        filename: file.name,
        contentType: file.type,
        size: file.size,
      });
      await api.put(presign.url, file, { headers: { 'Content-Type': file.type } });
      setCoverUrl(`/api/media/raw/${presign.key}`);
      toast.success('Gambar sampul berhasil diunggah.');
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setUploadingCover(false);
    }
  };

  const save = useMutation({
    mutationFn: async () => {
      const payload = { title: title.trim(), excerpt, content, coverUrl: coverUrl.trim(), status };
      if (isNew) return adminCreateArticle(payload);
      return adminUpdateArticle(id!, payload);
    },
    onSuccess: (saved) => {
      toast.success(isNew ? 'Artikel dibuat.' : 'Artikel disimpan.');
      qc.invalidateQueries({ queryKey: ['admin-articles'] });
      qc.invalidateQueries({ queryKey: ['admin-article', saved.id] });
      if (isNew) navigate(`/admin/artikel/${saved.id}`, { replace: true });
      else {
        // refresh loaded state if slug/title changed
        setLoadedId(saved.id);
        setTitle(saved.title);
        setExcerpt(saved.excerpt || '');
        setCoverUrl(saved.coverUrl || '');
        setStatus(saved.status);
        setContent(saved.content || '');
      }
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const previewHref =
    !isNew && article.data
      ? `/artikel/${article.data.slug}${article.data.status !== 'published' ? '?preview=1' : ''}`
      : '';

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <DashboardSidebar
        caption="Panel Admin"
        items={[{ key: 'back', label: 'Kembali ke Artikel', icon: ArrowLeft }]}
        activeKey="back"
        onSelect={() => navigate('/admin')}
      />
      <div className="min-w-0 flex-1">
        <PanelHeader caption="Panel Admin" activeLabel={isNew ? 'Artikel Baru' : 'Edit Artikel'} />
        <div className="flex min-h-[calc(100dvh-72px)] flex-col lg:h-[calc(100dvh-72px)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3 lg:px-6">
            <div className="min-w-0">
              <Link
                to="/admin"
                className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-widest text-[var(--fg-soft)] hover:text-[var(--accent)]"
              >
                <ArrowLeft className="size-3.5" /> Daftar Artikel
              </Link>
              <h1 className="mt-1 truncate text-xl font-extrabold tracking-tight">
                {isNew ? 'Tulis Artikel Baru' : title || 'Edit Artikel'}
              </h1>
              <p className="break-all font-mono text-[10px] text-[var(--fg-soft)]">
                Slug otomatis: /artikel/{currentSlug || '...'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!isNew && article.data && (
                <a
                  href={previewHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--line-strong)] px-4 text-sm font-semibold hover:border-[var(--accent)] hover:text-[var(--accent)]"
                >
                  <ExternalLink className="size-4" />{' '}
                  {article.data.status === 'published' ? 'Lihat Publik' : 'Pratinjau'}
                </a>
              )}
              <Button
                onClick={() => save.mutate()}
                disabled={save.isPending || !title.trim() || (!isNew && article.isLoading)}
              >
                <Save className="size-4" /> {save.isPending ? 'Menyimpan…' : 'Simpan'}
              </Button>
            </div>
          </div>

          {!isNew && article.isLoading ? (
            <div className="p-8 text-sm text-[var(--fg-soft)]">Memuat artikel…</div>
          ) : !isNew && article.isError ? (
            <div className="p-8 text-sm text-[var(--stamp)]">Artikel tidak ditemukan.</div>
          ) : (
            <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-2">
              {/* Editor */}
              <div className="min-h-0 overflow-y-auto border-b border-[var(--line)] p-4 lg:border-b-0 lg:border-r lg:p-6">
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="a-title">Judul</Label>
                    <Input
                      id="a-title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Judul artikel"
                    />
                    {!isNew && article.data && autoSlug !== article.data.slug && title.trim() && (
                      <p className="mt-1 font-mono text-[10px] text-amber-600">
                        Slug akan diperbarui mengikuti judul saat disimpan.
                      </p>
                    )}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="a-status">Status</Label>
                      <Select
                        id="a-status"
                        value={status}
                        onChange={(e) => setStatus(e.target.value as 'draft' | 'published')}
                      >
                        <option value="draft">Draft</option>
                        <option value="published">Published</option>
                      </Select>
                    </div>
                    <div>
                      <Label>Gambar Sampul (opsional)</Label>
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          className={cn(
                            'inline-flex h-11 cursor-pointer items-center rounded-lg border border-[var(--line-strong)] px-4 text-sm font-semibold transition hover:border-[var(--accent)] hover:text-[var(--accent)]',
                            uploadingCover && 'pointer-events-none opacity-60',
                          )}
                        >
                          {uploadingCover ? 'Mengunggah…' : 'Unggah Gambar'}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            className="hidden"
                            onChange={(e) => void uploadCover(e.target.files?.[0])}
                          />
                        </label>
                        {coverUrl && (
                          <button
                            type="button"
                            className="text-xs font-semibold text-[var(--stamp)] underline"
                            onClick={() => setCoverUrl('')}
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="a-excerpt">Ringkasan (excerpt)</Label>
                    <Textarea
                      id="a-excerpt"
                      value={excerpt}
                      onChange={(e) => setExcerpt(e.target.value)}
                      rows={2}
                      placeholder="Ringkasan singkat artikel (opsional)"
                    />
                  </div>
                  <div>
                    <Label>Konten</Label>
                    <RichEditor value={content} onChange={setContent} />
                  </div>
                </div>
              </div>

              {/* Preview */}
              <div className="min-h-0 overflow-y-auto bg-[var(--bg-soft)]/40 p-4 lg:p-6">
                <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--fg-soft)]">
                  Pratinjau Hasil
                </p>
                <ChartCard className="overflow-hidden">
                  {coverUrl && (
                    <img
                      src={coverUrl}
                      alt={title || 'Sampul'}
                      className="aspect-[21/9] w-full object-cover"
                    />
                  )}
                  <div className="px-5 py-6 sm:px-7">
                    <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                      {status === 'published'
                        ? 'Akan tampil sebagai: Published'
                        : 'Status: Draft (pratinjau)'}
                    </p>
                    <h2 className="mt-2 text-2xl font-extrabold tracking-tight">
                      {title || 'Judul artikel akan tampil di sini'}
                    </h2>
                    {excerpt && (
                      <p className="mt-3 text-sm leading-relaxed text-[var(--fg-soft)]">
                        {excerpt}
                      </p>
                    )}
                    {content ? (
                      <div
                        className="article-html mt-5"
                        dangerouslySetInnerHTML={{ __html: sanitizeHtml(content) }}
                      />
                    ) : (
                      <p className="mt-5 text-sm italic text-[var(--fg-soft)]">
                        Mulai menulis konten untuk melihat pratinjau…
                      </p>
                    )}
                  </div>
                </ChartCard>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

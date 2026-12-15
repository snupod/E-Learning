import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { myEnrollments, myPayments, myCertificates, issueCertificate } from '../lib/api.js';
import { Header } from '../components/Header.js';
import { ChartCard } from '../components/ui/ChartCard.js';
import { DataTable } from '../components/ui/DataTable.js';
import { Ekg } from '../components/ui/Ekg.js';
import { Stamp } from '../components/ui/Stamp.js';
import { Button } from '../components/ui/inputs.js';
import { cn } from '../lib/utils.js';
import { useMediaUrl } from '../lib/media.js';
import { InvoiceDownload } from '../components/InvoiceDownload.js';
import { toast } from '../lib/toast.js';

type Tab = 'kursus' | 'transaksi' | 'sertifikat';

export function Belajar() {
  const [tab, setTab] = useState<Tab>('kursus');
  return (
    <div className="min-h-screen">
      <Header />
      <div className="mx-auto max-w-6xl px-4 py-10">
        <h1 className="text-3xl font-extrabold tracking-tight">Lembar Belajar Saya</h1>
        <div className="mt-6 flex flex-wrap gap-2">
          <TabChip active={tab === 'kursus'} onClick={() => setTab('kursus')}>
            Kursus Saya
          </TabChip>
          <TabChip active={tab === 'transaksi'} onClick={() => setTab('transaksi')}>
            Transaksi
          </TabChip>
          <TabChip active={tab === 'sertifikat'} onClick={() => setTab('sertifikat')}>
            Sertifikat
          </TabChip>
        </div>
        <div className="mt-6">
          {tab === 'kursus' && <TabKursus />}
          {tab === 'transaksi' && <TabTransaksi />}
          {tab === 'sertifikat' && <TabSertifikat />}
        </div>
      </div>
    </div>
  );
}

function TabKursus() {
  const list = useQuery({ queryKey: ['my-enrollments'], queryFn: () => myEnrollments(1, 50) });
  if (list.isLoading) return <SkeletonRows />;
  if (!list.data || list.data.items.length === 0) {
    return (
      <ChartCard className="px-6 py-12 text-center">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-xl bg-[var(--chip)] text-2xl">
          📚
        </div>
        <p className="text-lg font-extrabold">Belum ada kursus di daftar belajar Anda</p>
        <p className="mt-1.5 text-sm text-[var(--fg-soft)]">
          Pilih kursus gratis maupun berbayar, mulai belajar, dan raih sertifikat terverifikasi.
        </p>
        <Link
          to="/courses"
          className="mt-6 inline-flex h-11 items-center rounded-lg bg-[image:var(--grad)] px-6 text-sm font-bold text-white transition hover:shadow-[var(--shadow-lift)]"
        >
          Jelajahi Katalog →
        </Link>
      </ChartCard>
    );
  }
  return (
    <div className="space-y-4">
      {list.data.items.map((row) => (
        <CourseRow key={row.enrollment.id} row={row} />
      ))}
    </div>
  );
}

function CourseRow({ row }: { row: Awaited<ReturnType<typeof myEnrollments>>['items'][number] }) {
  const completed = Boolean(row.enrollment.completedAt);
  const percent = row.enrollment.progressPercent;
  const thumbUrl = useMediaUrl(row.course.thumbnailKey);
  const initials = row.course.title
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <article className="group flex flex-col gap-4 rounded-[12px] border border-[var(--line)] bg-[var(--card)] p-4 shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)] sm:flex-row sm:items-center">
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt={row.course.title}
          className="h-24 w-full shrink-0 rounded-xl object-cover sm:h-28 sm:w-36"
        />
      ) : (
        <div className="grid h-24 w-full shrink-0 place-items-center rounded-xl bg-[image:var(--grad)] sm:h-28 sm:w-36">
          <span className="text-3xl font-extrabold text-white/95">{initials || 'MC'}</span>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/belajar/${row.course.id}`}
            className="text-lg font-extrabold leading-snug transition hover:text-[var(--accent)]"
          >
            {row.course.title}
          </Link>
          <Stamp tone={completed ? 'terbit' : 'info'} className="shrink-0">
            {completed ? 'LULUS' : percent === 0 ? 'BELUM MULAI' : 'BERLANJUT'}
          </Stamp>
        </div>
        <p className="mt-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--fg-soft)]">
          {row.course.lectureCount} materi ·{' '}
          {row.enrollment.source === 'purchased'
            ? 'BERBAYAR'
            : row.enrollment.source === 'manual'
              ? 'GRATIS (GRANT)'
              : 'GRATIS'}
          {completed &&
            ` · SELESAI ${new Date(row.enrollment.completedAt!).toLocaleDateString('id-ID')}`}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Ekg percent={percent} className="w-full max-w-[240px]" />
          <Link
            to={`/belajar/${row.course.id}${!completed && row.enrollment.lastLectureId ? `?lectureId=${row.enrollment.lastLectureId}` : ''}`}
            className="shrink-0"
          >
            <Button size="sm" variant={completed ? 'outline' : 'primary'} className="text-xs">
              {completed ? 'Tinjau Materi' : percent === 0 ? 'Mulai Belajar' : 'Lanjutkan'} →
            </Button>
          </Link>
        </div>
      </div>
    </article>
  );
}

function TabTransaksi() {
  const list = useQuery({ queryKey: ['my-payments'], queryFn: () => myPayments() });
  if (list.isLoading) return <SkeletonRows />;
  if (!list.data || list.data.items.length === 0)
    return (
      <ChartCard className="px-6 py-12 text-center">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-xl bg-[var(--chip)] text-2xl">
          🧾
        </div>
        <p className="text-lg font-extrabold">Belum ada transaksi</p>
        <p className="mt-1.5 text-sm text-[var(--fg-soft)]">
          Kursus berbayar yang Anda beli akan tercatat di sini.
        </p>
      </ChartCard>
    );
  return (
    <ChartCard className="px-6 py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-extrabold">Riwayat Transaksi</h3>
        <span className="font-mono text-[11px] text-[var(--fg-soft)]">
          {list.data.total} records
        </span>
      </div>
      <div className="overflow-x-auto">
        <DataTable
          minW="min-w-[560px]"
          zebra
          rows={list.data.items}
          rowKey={(t) => t.id}
          columns={[
            {
              key: 'order',
              header: 'Order',
              render: (t) => <span className="font-mono text-xs">{t.orderId.slice(0, 28)}…</span>,
            },
            {
              key: 'amount',
              header: 'Nilai',
              render: (t) => (
                <span className="font-mono text-xs font-semibold">
                  Rp{t.grossAmount.toLocaleString('id-ID')}
                </span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (t) => (
                <Stamp tone={t.status === 'settlement' ? 'terbit' : 'info'}>{t.status}</Stamp>
              ),
            },
            {
              key: 'time',
              header: 'Waktu',
              headerClassName: 'text-right',
              cellClassName: 'text-right',
              render: (t) => (
                <span className="font-mono text-[11px] text-[var(--fg-soft)]">
                  {t.createdAt ? new Date(t.createdAt).toLocaleString('id-ID') : '—'}
                </span>
              ),
            },
            {
              key: 'invoice',
              header: 'Invoice',
              render: (t) => (
                <InvoiceDownload orderId={t.orderId} invoiceNumber={t.invoiceNumber} />
              ),
            },
          ]}
        />
      </div>
    </ChartCard>
  );
}

function TabSertifikat() {
  const list = useQuery({
    queryKey: ['my-certs'],
    queryFn: () => myCertificates(1, 50),
    // PDF dirender via antrean — cek ulang selama masih ada yang 'processing'.
    refetchInterval: (q) =>
      q.state.data?.items.some((c) => c.status === 'processing') ? 2_000 : false,
  });
  if (list.isLoading) return <SkeletonRows />;
  if (!list.data || list.data.items.length === 0)
    return (
      <ChartCard className="px-6 py-12 text-center">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-xl bg-[var(--chip)] text-2xl">
          🎓
        </div>
        <p className="text-lg font-extrabold">Belum ada sertifikat</p>
        <p className="mt-1.5 text-sm text-[var(--fg-soft)]">
          Selesaikan seluruh materi kursus untuk mencetak sertifikat berkode unik.
        </p>
      </ChartCard>
    );
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {list.data.items.map((c) => (
        <ChartCard key={c.id} className="h-full px-6 py-6">
          <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
            Kode Verifikasi
          </p>
          <p className="font-mono text-lg font-bold text-[var(--accent)]">{c.code}</p>
          <p className="mt-2 text-sm">{c.courseTitle ?? 'Kursus'}</p>
          <p className="font-mono text-[11px] text-[var(--fg-soft)]">
            {new Date(c.issuedAt).toLocaleDateString('id-ID')}
          </p>
          {c.status === 'processing' && (
            <p className="mt-2 text-xs font-semibold text-[var(--fg-soft)]">
              Sedang diproses…
            </p>
          )}
          {c.downloadUrl && (
            <button
              type="button"
              onClick={() => void downloadCertificate(c.downloadUrl, c.code)}
              className="mt-4 inline-block rounded-lg border border-[var(--line-strong)] px-4 py-2 text-xs font-semibold hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              Unduh PDF
            </button>
          )}
        </ChartCard>
      ))}
    </div>
  );
}

/** Unduh sertifikat via Blob URL — atribut download diabaikan browser untuk URL lintas-origin. */
async function downloadCertificate(url: string | undefined, code: string): Promise<void> {
  if (!url) return;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = `sertifikat-${code}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 30_000);
    toast.success('Sertifikat berhasil diunduh.');
  } catch {
    toast.error('Gagal mengunduh sertifikat.');
  }
}

export function IssueButton({ courseId }: { courseId: string }) {
  const useQC = useQueryClient();
  const navigate = useNavigate();
  const mut = useMutation({
    mutationFn: () => issueCertificate(courseId),
    onSuccess: async (cert) => {
      useQC.invalidateQueries({ queryKey: ['my-certs'] });
      if (cert.status === 'processing') {
        // Render PDF dipindahkan ke antrean — daftar di tab Sertifikat akan
        // memuat unduhannya begitu statusnya 'ready'.
        toast.info('Sertifikat sedang diproses — sebentar lagi muncul di tab Sertifikat.');
        navigate('/belajar', { state: { tab: 'sertifikat' } });
        return;
      }
      if (cert.downloadUrl) {
        // Memicu unduhan langsung: fetch → Blob URL. Atribut `download` diabaikan
        // browser untuk URL lintas-origin (presigned MinIO ≠ origin web), sehingga
        // tanpa Blob URL klik tadi justru NAVIGASI ke PDF, bukan mengunduh.
        try {
          const res = await fetch(cert.downloadUrl);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `sertifikat-${cert.code || courseId}.pdf`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 30_000);
          toast.success('Sertifikat berhasil diunduh.');
        } catch {
          toast.error('Gagal mengunduh sertifikat — dibuka di tab Sertifikat.');
          navigate('/belajar', { state: { tab: 'sertifikat' } });
        }
      } else {
        // Cadangan bila URL unduhan tidak tersedia.
        navigate('/belajar', { state: { tab: 'sertifikat' } });
      }
    },
    onError: (e) =>
      toast.error(
        String(
          (e as { response?: { data?: { message?: string } } }).response?.data?.message ??
            'Gagal mencetak sertifikat',
        ),
      ),
  });
  return (
    <Button
      variant="violet"
      onClick={() => mut.mutate()}
      disabled={mut.isPending}
      className="text-xs"
    >
      {mut.isPending ? 'Mencetak...' : 'Ambil Sertifikat'}
    </Button>
  );
}

function TabChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'rounded-lg border px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] transition',
        active
          ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent-hard)]'
          : 'border-[var(--line-strong)] text-[var(--fg-soft)] hover:border-[var(--accent)]',
      )}
    >
      {children}
    </button>
  );
}

export function SkeletonRows(): React.JSX.Element {
  return (
    <div className="space-y-4">
      {Array.from({ length: 3 }).map((_, i) => (
        <div
          key={i}
          className="flex h-32 animate-pulse gap-4 rounded-[12px] border border-[var(--line)] bg-[var(--bg-soft)] p-4"
        >
          <div className="h-24 w-full rounded-xl sm:w-36" />
          <div className="flex-1 space-y-3 pt-2" />
        </div>
      ))}
    </div>
  );
}

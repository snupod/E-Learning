import { Link, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { syncOrder } from '../lib/api.js';
import { Header } from '../components/Header.js';
import { ChartCard } from '../components/ui/ChartCard.js';
import { Stamp } from '../components/ui/Stamp.js';
import { Button } from '../components/ui/inputs.js';
import { formatIDR } from '../lib/utils.js';

const STATUS_VIEW: Record<
  string,
  { label: string; desc: string; tone: 'terbit' | 'review' | 'ditolak'; icon: string; ring: string }
> = {
  settlement: {
    label: 'Pembayaran Berhasil',
    desc: 'Kursus sudah aktif di akun Anda. Selamat belajar!',
    tone: 'terbit',
    icon: '✓',
    ring: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
  pending: {
    label: 'Menunggu Pembayaran',
    desc: 'Status pembayaran masih diproses; halaman ini diperbarui otomatis.',
    tone: 'review',
    icon: '⏳',
    ring: 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
  },
  expire: {
    label: 'Pembayaran Kedaluwarsa',
    desc: 'Waktu pembayaran habis. Silakan buat pesanan baru dari halaman kursus.',
    tone: 'ditolak',
    icon: '✕',
    ring: 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
  },
  cancel: {
    label: 'Pembayaran Dibatalkan',
    desc: 'Transaksi dibatalkan. Silakan buat pesanan baru dari halaman kursus.',
    tone: 'ditolak',
    icon: '✕',
    ring: 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
  },
  deny: {
    label: 'Pembayaran Ditolak',
    desc: 'Pembayaran ditolak penyedia layanan. Coba metode pembayaran lain.',
    tone: 'ditolak',
    icon: '✕',
    ring: 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
  },
  refund: {
    label: 'Dana Dikembalikan',
    desc: 'Dana sudah dikembalikan. Hubungi dukungan bila ada pertanyaan.',
    tone: 'review',
    icon: '↩',
    ring: 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
  },
};

const PAY_STAMP: Record<string, 'terbit' | 'review' | 'ditolak' | 'draft'> = {
  settlement: 'terbit',
  pending: 'review',
  expire: 'ditolak',
  cancel: 'ditolak',
  deny: 'ditolak',
  refund: 'review',
};

/**
 * Landing kembalian dari Midtrans Snap (callbacks.finish). Midtrans menambahkan
 * query order_id & transaction_status pada redirect.
 */
export function PaymentFinish() {
  const [params] = useSearchParams();
  const queryClient = useQueryClient();
  const orderId = params.get('order_id') ?? '';

  // Sinkron realtime: status ditanyakan langsung ke Midtrans via API, diulang tiap
  // 3 detik selama masih pending — tanpa menunggu webhook/job rekonsiliasi.
  const sync = useQuery({
    queryKey: ['payment-sync', orderId],
    queryFn: () => syncOrder(orderId),
    enabled: Boolean(orderId),
    retry: false,
    refetchInterval: (query) =>
      (query.state.data?.status ?? 'pending') === 'pending' ? 3_000 : false,
  });

  const status = sync.data?.status ?? params.get('transaction_status') ?? 'pending';
  const item = sync.data;
  const view = STATUS_VIEW[status] ?? STATUS_VIEW.pending;
  const settled = status === 'settlement' && Boolean(item?.courseId);

  // Begitu sukses, buang cache enrollment agar halaman course & /belajar
  // langsung menampilkan status terbeli.
  useEffect(() => {
    if (status === 'settlement') {
      void queryClient.invalidateQueries({ queryKey: ['enrollment-of'] });
      void queryClient.invalidateQueries({ queryKey: ['my-enrollments'] });
      void queryClient.invalidateQueries({ queryKey: ['my-payments'] });
    }
  }, [status, queryClient]);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-14">
        <ChartCard className="overflow-hidden px-0 py-0">
          <div className="flex flex-col items-center gap-3 border-b border-[var(--bg-soft)] bg-[var(--bg-soft)]/40 px-6 py-8 text-center">
            <span
              className={`flex h-14 w-14 items-center justify-center rounded-full text-2xl font-black ${view.ring}`}
            >
              {view.icon}
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight">{view.label}</h1>
            <Stamp tone={PAY_STAMP[status] ?? 'review'}>{status}</Stamp>
          </div>
          <div className="px-6 py-5">
            {item ? (
              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--fg-soft)]">Produk</dt>
                  <dd className="text-right font-semibold">
                    {item.courseTitle ?? 'Kursus'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--fg-soft)]">Nomor Pesanan</dt>
                  <dd className="font-mono text-xs">{item.orderId}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--fg-soft)]">Jumlah</dt>
                  <dd className="font-mono font-bold">{formatIDR(item.grossAmount)}</dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-[var(--fg-soft)]">
                {orderId
                  ? `Memuat detail pesanan ${orderId}…`
                  : 'Tidak ada nomor pesanan pada tautan ini.'}
              </p>
            )}
            <p className="mt-4 text-sm text-[var(--fg-soft)]">{view.desc}</p>
            <div className="mt-6 grid gap-3">
              {settled ? (
                <Link to={`/belajar/${item!.courseId}`} className="w-full">
                  <Button className="w-full">Masuk Kursus</Button>
                </Link>
              ) : (
                <Link to="/belajar" className="w-full">
                  <Button className="w-full">Kursus Saya</Button>
                </Link>
              )}
              <Link to="/belajar" className="w-full">
                <Button variant="outline" className="w-full">
                  Katalog Kursus
                </Button>
              </Link>
            </div>
          </div>
        </ChartCard>
      </div>
    </div>
  );
}

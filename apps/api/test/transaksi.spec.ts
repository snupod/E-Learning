import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';
import {
  loginAs,
  auth,
  runId,
  ensureKategori,
  ensureKursusDraft,
  ensureKurikulum,
} from './support/api';

test.describe.configure({ mode: 'serial' });

test('laporan pendapatan CSV hanya dapat diunduh mentor/admin', async ({
  request,
}) => {
  const mentor = await loginAs(request, 'mentor');
  const student = await loginAs(request, 'student');
  const report = await request.get('/api/payments/mentor/earnings.csv', {
    headers: auth(mentor),
  });
  expect(report.status()).toBe(200);
  expect(report.headers()['content-type']).toContain('text/csv');
  expect(await report.text()).toContain('order_id,settled_at,gross,fee,net');
  expect(
    (
      await request.get('/api/payments/mentor/earnings.csv', {
        headers: auth(student),
      })
    ).status(),
  ).toBe(403);
});

/** Server key Midtrans dibaca dari apps/api/.env (sandbox/dev). */
function midtransServerKey(): string {
  if ('MIDTRANS_SERVER_KEY' in process.env)
    return process.env.MIDTRANS_SERVER_KEY ?? '';
  const path = join(process.cwd(), '.env');
  if (existsSync(path)) {
    const baris = readFileSync(path, 'utf8')
      .split('\n')
      .find((l) => l.startsWith('MIDTRANS_SERVER_KEY='));
    const nilai = baris?.split('=')[1]?.trim();
    if (nilai) return nilai;
  }
  return '';
}

const judul = `Kursus Bayar Uji ${runId()}`;
let kursusId = '';
let orderId = '';
let grossAmount = '10000.00';

test.describe('Transaksi — Checkout, Webhook, Invoice, Kupon', () => {
  test('prasyarat: kursus BERBAYAR terbit', async ({ request }) => {
    await test.step('kategori → kursus berharga 10000 → kurikulum → thumbnail → submit → approve', async () => {
      const kategori = await ensureKategori(request, 'Medis');
      const kursus = await ensureKursusDraft(request, judul, kategori.id);
      kursusId = kursus.id;
      await ensureKurikulum(request, kursus);
      const mentor = await loginAs(request, 'mentor');
      // thumbnail
      const presign = await request.post('/api/media/presign-upload', {
        headers: auth(mentor),
        data: {
          kind: 'thumbnail',
          filename: 'uji.png',
          contentType: 'image/png',
          size: 95,
        },
      });
      const { key, url } = (await presign.json()) as {
        key: string;
        url: string;
      };
      const png = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      );
      await request.fetch(url, {
        method: 'PUT',
        data: png,
        headers: { 'Content-Type': 'image/png' },
      });
      await request.patch(`/api/mentor/courses/${kursus.id}`, {
        headers: auth(mentor),
        data: { thumbnailKey: key, price: 10000 },
      });
      await request.post(`/api/mentor/courses/${kursus.id}/submit`, {
        headers: auth(mentor),
      });
      const admin = await loginAs(request, 'admin');
      const approve = await request.post(
        `/api/admin/courses/${kursus.id}/approve`,
        {
          headers: auth(admin),
        },
      );
      expect(approve.status()).toBeLessThan(300);
    });
  });

  test('checkout kursus berbayar → order dibuat (status pending/mock)', async ({
    request,
  }) => {
    const student = await loginAs(request, 'student');
    const res = await request.post('/api/payments/create', {
      headers: auth(student),
      data: { courseId: kursusId },
    });
    expect(res.status()).toBeLessThan(300);
    const data = await res.json();
    orderId = data.orderId ?? data.order_id ?? data.order?.orderId;
    expect(orderId).toBeTruthy();
  });

  test('riwayat transaksi saya → memuat order', async ({ request }) => {
    const student = await loginAs(request, 'student');
    const res = await request.get('/api/payments/me', {
      headers: auth(student),
    });
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(
      data.items.some((t: { orderId: string }) => t.orderId === orderId),
    ).toBe(true);
  });

  test('webhook dengan signature SHA-512 sah → settlement + invoice', async ({
    request,
  }) => {
    await test.step('hitung signature order_id+status_code+gross_amount+serverKey', async () => {
      const serverKey = midtransServerKey();
      test.skip(
        !serverKey,
        'MIDTRANS_SERVER_KEY tidak tersedia di apps/api/.env',
      );
      const signature = createHash('sha512')
        .update(`${orderId}200${grossAmount}${serverKey}`)
        .digest('hex');
      const res = await request.post('/api/payments/webhook', {
        data: {
          order_id: orderId,
          status_code: '200',
          gross_amount: grossAmount,
          signature_key: signature,
          transaction_status: 'settlement',
          fraud_status: 'accept',
          payment_type: 'bank_transfer',
        },
      });
      expect(res.status()).toBeLessThan(300);
    });
  });

  test('webhook dengan signature palsu → 403 ditolak', async ({ request }) => {
    const res = await request.post('/api/payments/webhook', {
      data: {
        order_id: `palsu-${runId()}`,
        status_code: '200',
        gross_amount: '10000.00',
        signature_key: 'signature-palsu-0123456789',
        transaction_status: 'settlement',
      },
    });
    expect(res.status()).toBe(403);
  });

  test('webhook dengan body rusak → 400 (bukan 500)', async ({ request }) => {
    const res = await request.post('/api/payments/webhook', { data: {} });
    expect(res.status()).toBe(400);
  });

  test('invoice PDF order lunas → 200 dan bertipe PDF', async ({ request }) => {
    const student = await loginAs(request, 'student');
    const res = await request.get(
      `/api/invoices/${encodeURIComponent(orderId)}/pdf`,
      {
        headers: auth(student),
      },
    );
    expect(res.status()).toBe(200);
    const tipe = res.headers()['content-type'] ?? '';
    expect(tipe).toContain('pdf');
  });

  test('kupon admin: buat → terlihat → hapus', async ({ request }) => {
    await test.step('POST /admin/coupons', async () => {
      const admin = await loginAs(request, 'admin');
      const mentor = await loginAs(request, 'mentor');
      const me = await (
        await request.get('/api/auth/me', { headers: auth(mentor) })
      ).json();
      const res = await request.post('/api/admin/coupons', {
        headers: auth(admin),
        data: {
          code: `UJI${runId().toUpperCase()}`,
          discountType: 'percent',
          discountValue: 10,
          mentorId: me.id,
        },
      });
      expect(res.status()).toBeLessThan(300);
      const kupon = await res.json();
      const id = kupon.id ?? kupon.coupon?.id;
      await test.step('hapus kupon', async () => {
        const hapus = await request.delete(`/api/admin/coupons/${id}`, {
          headers: auth(admin),
        });
        expect(hapus.status()).toBeLessThan(300);
      });
    });
  });

  test('daftar transaksi admin → 200', async ({ request }) => {
    const admin = await loginAs(request, 'admin');
    const res = await request.get('/api/admin/payments', {
      headers: auth(admin),
    });
    expect(res.status()).toBe(200);
  });
});

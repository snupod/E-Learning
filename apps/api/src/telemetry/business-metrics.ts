import { metrics } from '@opentelemetry/api';
const meter = metrics.getMeter('lms-business');
export const enrollBerhasil = meter.createCounter('lms.enroll_berhasil', {
  unit: '1',
});
export const kuisSelesai = meter.createCounter('lms.kuis_selesai', {
  unit: '1',
});
export const pembayaranSukses = meter.createCounter('lms.pembayaran_sukses', {
  unit: '1',
});

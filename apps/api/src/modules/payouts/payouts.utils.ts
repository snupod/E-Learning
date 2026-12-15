/** Format rupiah untuk pesan server-side (tanpa dependensi web). */
export function formatIDR(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

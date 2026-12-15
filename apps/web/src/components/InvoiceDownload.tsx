import { useMutation } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { downloadInvoice } from '../lib/api.js';
import { toast } from '../lib/toast.js';
import { Button } from './ui/inputs.js';

export function InvoiceDownload({
  orderId,
  invoiceNumber,
}: {
  orderId: string;
  invoiceNumber?: string;
}) {
  const download = useMutation({
    mutationFn: () => downloadInvoice(orderId, invoiceNumber!),
    onError: () => toast.error('Invoice gagal diunduh. Silakan coba lagi.'),
  });
  if (!invoiceNumber) return <span className="text-xs text-[var(--fg-soft)]">—</span>;
  return (
    <Button
      type="button"
      variant="outline"
      disabled={download.isPending}
      onClick={() => download.mutate()}
    >
      <Download aria-hidden className="mr-1 size-3.5" />
      {download.isPending ? 'Mengunduh...' : 'Invoice PDF'}
    </Button>
  );
}

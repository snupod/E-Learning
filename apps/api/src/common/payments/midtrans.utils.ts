import { createHash, timingSafeEqual } from 'node:crypto';
import type { TransactionStatus } from '../../shared/index.js';
import type { PaymentWebhookInput } from '../../modules/payments/payments.schemas.js';

export function verifyMidtransSignature(
  body: PaymentWebhookInput,
  serverKey: string,
): boolean {
  if (!serverKey || !/^[a-f0-9]{128}$/i.test(body.signature_key)) return false;
  const expected = createHash('sha512')
    .update(
      `${body.order_id}${body.status_code}${body.gross_amount}${serverKey}`,
    )
    .digest();
  return timingSafeEqual(expected, Buffer.from(body.signature_key, 'hex'));
}

export function midtransStatus(
  body: PaymentWebhookInput,
): TransactionStatus | null {
  if (body.transaction_status === 'capture') {
    return body.status_code === '200' && body.fraud_status === 'accept'
      ? 'settlement'
      : null;
  }
  if (body.transaction_status === 'settlement') {
    return body.status_code === '200' &&
      (!body.fraud_status || body.fraud_status === 'accept')
      ? 'settlement'
      : null;
  }
  const statuses: Record<string, TransactionStatus> = {
    pending: 'pending',
    deny: 'deny',
    cancel: 'cancel',
    expire: 'expire',
    refund: 'refund',
    partial_refund: 'refund',
  };
  return statuses[body.transaction_status] ?? null;
}

export function canTransitionPayment(
  current: string,
  incoming: TransactionStatus,
): boolean {
  if (current === 'refund') return false;
  if (current === 'settlement') return incoming === 'refund';
  if (incoming === 'pending') return current === 'pending';
  return true;
}

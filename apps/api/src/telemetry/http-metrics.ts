import type { Request, Response, NextFunction } from 'express';
import { metrics } from '@opentelemetry/api';
const meter = metrics.getMeter('lms-http');
const requests = meter.createCounter('lms.http.requests', { unit: '1' });
const duration = meter.createHistogram('lms.http.request.duration', {
  unit: 's',
  advice: {
    explicitBucketBoundaries: [
      0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10,
    ],
  },
});
export function httpMetrics(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const start = performance.now();
  res.once('finish', () => {
    const attributes = {
      method: req.method,
      route: String(req.route?.path ?? '/unmatched'),
      status_code: String(res.statusCode),
    };
    requests.add(1, attributes);
    duration.record((performance.now() - start) / 1000, attributes);
  });
  next();
}

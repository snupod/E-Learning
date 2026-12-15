import type { Request, Response, NextFunction } from 'express';

export function privacyHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, nosnippet');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.vary('Authorization');
  res.vary('Cookie');
  next();
}

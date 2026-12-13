import type { NextFunction, Request, Response } from 'express';

const WINDOW_MS = 60_000;

/** Per client address, per minute: all requests and, separately, rejected tokens. In memory on purpose. */
export function rateLimit(maxRequests = 300, maxFailures = 20) {
  let windowStart = Date.now();
  const requests = new Map<string, number>();
  const failures = new Map<string, number>();

  return (req: Request, res: Response, next: NextFunction) => {
    if (Date.now() - windowStart >= WINDOW_MS) {
      windowStart = Date.now();
      requests.clear();
      failures.clear();
    }
    // Behind `tailscale serve/funnel` the socket is the proxy; the last entry is the one the proxy added.
    const client = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',').pop()!.trim();
    const count = (requests.get(client) ?? 0) + 1;
    requests.set(client, count);
    if (count > maxRequests || (failures.get(client) ?? 0) >= maxFailures) {
      res.status(429).set('Retry-After', '60').end();
      return;
    }
    res.on('finish', () => {
      if (res.statusCode === 401) failures.set(client, (failures.get(client) ?? 0) + 1);
    });
    next();
  };
}

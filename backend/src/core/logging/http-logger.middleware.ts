import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { RequestContext } from '../context/request-context';

/**
 * Writes one access-log line per request when the response finishes:
 * method, path, status, duration and the request id.
 * Bodies, headers and query strings are never logged, so credentials and
 * personal data cannot leak through access logs.
 */
@Injectable()
export class HttpLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction): void {
    const start = process.hrtime.bigint();
    const path = req.originalUrl.split('?')[0];
    // 'finish' fires outside the request's async context, so keep a reference to its store now.
    const ctx = RequestContext.current();

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
      const entry = {
        msg: `${req.method} ${path} ${res.statusCode}`,
        method: req.method,
        path,
        status: res.statusCode,
        durationMs: Math.round(durationMs * 10) / 10,
        requestId: ctx?.requestId,
        userId: ctx?.userId,
      };
      if (res.statusCode >= 500) this.logger.error(entry);
      else if (res.statusCode >= 400) this.logger.warn(entry);
      else this.logger.log(entry);
    });

    next();
  }
}

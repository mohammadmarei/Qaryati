import { randomUUID } from 'node:crypto';
import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { RequestContext } from './request-context';

export const REQUEST_ID_HEADER = 'X-Request-Id';

// Accept a caller-supplied id only if it is short and safe to echo into logs.
const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Gives every request an id: reuses a valid incoming `X-Request-Id`
 * (useful when a gateway or the frontend already set one), otherwise
 * generates a UUID. The id is returned in the response header.
 */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = req.header(REQUEST_ID_HEADER);
    const requestId = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();

    res.setHeader(REQUEST_ID_HEADER, requestId);
    RequestContext.run({ requestId }, next);
  }
}

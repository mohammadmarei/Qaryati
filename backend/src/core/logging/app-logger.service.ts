import { Injectable, LoggerService } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import type { LogFormat, LogLevel } from '../config/env.validation';
import { RequestContext } from '../context/request-context';
import { redact } from './redact';

const LEVEL_RANK: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

interface LogEntry {
  time: string;
  level: LogLevel;
  context?: string;
  msg: string;
  requestId?: string;
  userId?: string | number;
  [key: string]: unknown;
}

/**
 * The application logger, also used by Nest itself.
 *
 * - `json` format (production): one JSON object per line, ready for a log
 *   collector; `pretty` (development): readable single lines.
 * - Every entry carries the current request id (and user id once auth sets it).
 * - Structured fields are passed through `redact`, so secrets are masked.
 *
 * Usage in any provider:
 *   private readonly logger = new Logger(MyService.name);
 *   this.logger.log({ msg: 'Village created', villageId });
 */
@Injectable()
export class AppLogger implements LoggerService {
  private readonly minRank: number;
  private readonly format: LogFormat;

  constructor(config: AppConfigService) {
    this.minRank = LEVEL_RANK[config.logging.level];
    this.format = config.logging.format;
  }

  log(message: unknown, ...optional: unknown[]): void {
    this.write('info', message, optional);
  }

  error(message: unknown, ...optional: unknown[]): void {
    this.write('error', message, optional);
  }

  warn(message: unknown, ...optional: unknown[]): void {
    this.write('warn', message, optional);
  }

  debug(message: unknown, ...optional: unknown[]): void {
    this.write('debug', message, optional);
  }

  verbose(message: unknown, ...optional: unknown[]): void {
    this.write('debug', message, optional);
  }

  fatal(message: unknown, ...optional: unknown[]): void {
    this.write('error', message, optional);
  }

  private write(level: LogLevel, message: unknown, optional: unknown[]): void {
    if (LEVEL_RANK[level] < this.minRank) return;

    // Nest calls logger.log(message, context) and logger.error(message, stack, context):
    // the last string argument is the context, an earlier one (for errors) the stack.
    const strings = optional.filter((o): o is string => typeof o === 'string');
    const context = strings.length > 0 ? strings[strings.length - 1] : undefined;
    const stack = level === 'error' && strings.length > 1 ? strings[0] : undefined;

    const entry: LogEntry = { time: new Date().toISOString(), level, context, msg: '' };

    if (message instanceof Error) {
      entry.msg = message.message;
      entry.stack = message.stack;
    } else if (message !== null && typeof message === 'object') {
      const { msg, message: m, ...fields } = redact(message) as Record<string, unknown>;
      entry.msg = String(msg ?? m ?? '');
      Object.assign(entry, fields);
    } else {
      entry.msg = String(message);
    }

    if (stack) entry.stack = stack;
    entry.requestId ??= RequestContext.requestId;
    entry.userId ??= RequestContext.userId;

    const line = this.format === 'json' ? JSON.stringify(entry) : this.pretty(entry);
    (level === 'error' ? process.stderr : process.stdout).write(line + '\n');
  }

  private pretty(entry: LogEntry): string {
    const { time, level, context, msg, requestId, userId, stack, ...fields } = entry;
    const extra = Object.entries(fields).filter(([, v]) => v !== undefined);
    const parts = [
      time,
      level.toUpperCase().padEnd(5),
      context ? `[${context}]` : '',
      msg,
      extra.length ? JSON.stringify(Object.fromEntries(extra)) : '',
      requestId ? `(req ${requestId}${userId !== undefined ? `, user ${userId}` : ''})` : '',
    ];
    const line = parts.filter(Boolean).join(' ');
    return typeof stack === 'string' ? `${line}\n${stack}` : line;
  }
}

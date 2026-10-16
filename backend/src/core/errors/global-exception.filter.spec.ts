import { ArgumentsHost, BadRequestException, ForbiddenException, InternalServerErrorException, Logger } from '@nestjs/common';
import { EntityNotFoundError, QueryFailedError } from 'typeorm';
import { BusinessRuleError, NotFoundError, ValidationFailedError } from '../../common/errors/domain-errors';
import { RequestContext } from '../context/request-context';
import type { ErrorResponse } from './error-response';
import { GlobalExceptionFilter } from './global-exception.filter';

function run(exception: unknown): { status: number; body: ErrorResponse } {
  const res = { headersSent: false, status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ originalUrl: '/api/v1/villages/7?include=all' }),
      getResponse: () => res,
    }),
  } as unknown as ArgumentsHost;

  RequestContext.run({ requestId: 'req-123' }, () => new GlobalExceptionFilter().catch(exception, host));

  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] };
}

describe('GlobalExceptionFilter', () => {
  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
  });

  afterAll(() => jest.restoreAllMocks());

  it('maps domain errors with their code and details', () => {
    const { status, body } = run(new ValidationFailedError([{ field: 'year', messages: ['year must be an integer'] }]));

    expect(status).toBe(400);
    expect(body).toMatchObject({
      statusCode: 400,
      error: 'VALIDATION_FAILED',
      details: [{ field: 'year', messages: ['year must be an integer'] }],
      requestId: 'req-123',
      path: '/api/v1/villages/7',
    });
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
  });

  it('maps NotFoundError to 404 and BusinessRuleError to 422', () => {
    expect(run(new NotFoundError('Village', 7)).body).toMatchObject({ statusCode: 404, error: 'NOT_FOUND', message: 'Village 7 not found' });
    expect(run(new BusinessRuleError('Duplicate year', 'POPULATION_DUPLICATE_YEAR')).body).toMatchObject({
      statusCode: 422,
      error: 'POPULATION_DUPLICATE_YEAR',
    });
  });

  it('maps Nest HTTP exceptions to a stable code', () => {
    expect(run(new ForbiddenException('Editors only')).body).toMatchObject({ statusCode: 403, error: 'FORBIDDEN', message: 'Editors only' });
    expect(run(new BadRequestException(['a', 'b'])).body.message).toBe('a; b');
  });

  it('translates known MySQL errors without leaking SQL', () => {
    const dup = new QueryFailedError('INSERT INTO villages …', [], Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' }));
    const { status, body } = run(dup);

    expect(status).toBe(409);
    expect(body.error).toBe('DUPLICATE_RESOURCE');
    expect(JSON.stringify(body)).not.toContain('INSERT');
  });

  it('maps EntityNotFoundError to 404', () => {
    expect(run(new EntityNotFoundError('Village', { id: 1 })).status).toBe(404);
  });

  it('hides the cause of unexpected errors', () => {
    const { status, body } = run(new Error('connect ECONNREFUSED 10.0.0.5:3306'));

    expect(status).toBe(500);
    expect(body).toMatchObject({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred', requestId: 'req-123' });
    expect(JSON.stringify(body)).not.toContain('ECONNREFUSED');
  });

  it('does not echo messages of 5xx HTTP exceptions', () => {
    expect(run(new InternalServerErrorException('db password wrong')).body.message).toBe('An unexpected error occurred');
  });

  it('maps raw body-parser errors such as oversized payloads', () => {
    const tooLarge = Object.assign(new Error('request entity too large'), { status: 413, type: 'entity.too.large' });

    expect(run(tooLarge).body).toMatchObject({ statusCode: 413, error: 'PAYLOAD_TOO_LARGE' });
  });
});

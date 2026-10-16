import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface HealthStatus {
  status: 'ok';
  uptimeSeconds: number;
  timestamp: string;
}

export interface ReadinessStatus extends HealthStatus {
  database: 'up';
}

/**
 * Health endpoints live outside /api/v1 so infrastructure can probe them
 * without knowing the API version.
 *
 * - GET /health        liveness: the process is up (Docker HEALTHCHECK).
 * - GET /health/ready  readiness: the database answers a trivial query.
 */
@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  @Get()
  check(): HealthStatus {
    return {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  async ready(): Promise<ReadinessStatus> {
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      throw new ServiceUnavailableException('Database is not reachable');
    }
    return { ...this.check(), database: 'up' };
  }
}

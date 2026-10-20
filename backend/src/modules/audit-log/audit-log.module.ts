import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogService } from './audit-log.service';
import { AuditLogsController } from './audit-logs.controller';
import { AuditLogsRepository } from './audit-logs.repository';
import { AuditLog } from './entities/audit-log.entity';

/**
 * Who changed what, and when (ADR-0006).
 *
 * Public API for other modules (import from `./index`):
 * - `AuditLogService.record(change, manager)` inside the transaction that makes the change.
 *
 * Depends on `core`, `common` and the permission layer (`sources-provenance/permissions`),
 * which has no dependencies of its own, so no module cycle appears.
 */
@Module({
  imports: [TypeOrmModule.forFeature([AuditLog])],
  controllers: [AuditLogsController],
  providers: [AuditLogsRepository, AuditLogService],
  exports: [AuditLogService],
})
export class AuditLogModule {}

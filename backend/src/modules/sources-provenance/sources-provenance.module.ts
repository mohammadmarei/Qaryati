import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogModule } from '../audit-log';
import { Source } from './entities/source.entity';
import { Verification } from './entities/verification.entity';
import { PermissionsController } from './permissions/permissions.controller';
import { PermissionsGuard } from './permissions/permissions.guard';
import { SourcesController } from './sources/sources.controller';
import { SourcesRepository } from './sources/sources.repository';
import { SourcesService } from './sources/sources.service';
import { VerificationsController } from './verification/verifications.controller';
import { VerificationService } from './verification/verification.service';
import { VerificationsRepository } from './verification/verifications.repository';

/**
 * Data quality: sources, the verification workflow and the permission policy
 * (who may create, update, verify or delete each kind of data).
 *
 * Public API for other modules (import from `./index`):
 * - `SourcesService.assertExists(id)` before linking a record to a source;
 * - `VerificationService.request / markChanged / remove` inside their transactions;
 * - `@RequirePermission(resource, action)` on their write endpoints.
 *
 * Depends on `core`, `common` and `audit-log` (every change is recorded in the same
 * transaction). It never calls content modules.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Source, Verification]), AuditLogModule],
  controllers: [SourcesController, VerificationsController, PermissionsController],
  providers: [SourcesRepository, SourcesService, VerificationsRepository, VerificationService, PermissionsGuard],
  exports: [SourcesService, VerificationService, PermissionsGuard],
})
export class SourcesProvenanceModule {}

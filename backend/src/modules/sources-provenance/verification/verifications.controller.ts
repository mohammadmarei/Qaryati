import { Body, Controller, Get, Param, ParseIntPipe, Patch, Query } from '@nestjs/common';
import type { Paginated } from '../../../common';
import type { AuthenticatedUser } from '../permissions/authenticated-user';
import { CurrentUser, RequirePermission } from '../permissions/require-permission.decorator';
import { DecideVerificationDto } from './dto/decide-verification.dto';
import { ListVerificationsQueryDto } from './dto/list-verifications-query.dto';
import type { VerificationResponse } from './dto/verification.response';
import { VerificationService } from './verification.service';

/**
 * `/api/v1/verifications` — the review queue. Signed-in users can read it;
 * reviewers and admins decide. Records enter the queue automatically when
 * they are created or changed.
 */
@Controller('verifications')
export class VerificationsController {
  constructor(private readonly verification: VerificationService) {}

  @Get()
  @RequirePermission('verification', 'read')
  list(@Query() query: ListVerificationsQueryDto): Promise<Paginated<VerificationResponse>> {
    return this.verification.list(query);
  }

  @Get(':id')
  @RequirePermission('verification', 'read')
  get(@Param('id', ParseIntPipe) id: number): Promise<VerificationResponse> {
    return this.verification.get(id);
  }

  @Patch(':id')
  @RequirePermission('verification', 'verify')
  decide(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DecideVerificationDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<VerificationResponse> {
    return this.verification.decide(id, dto, user);
  }
}

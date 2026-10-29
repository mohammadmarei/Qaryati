import { Controller, Get, Param, ParseIntPipe, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PROFILE_CACHE_TTL_MS, VillageProfileService, type VillageProfile } from './village-profile.service';

/** `GET /villages/:id/profile`: the whole village page in one response. Public, like every read. */
@Controller('villages')
export class VillageProfileController {
  constructor(private readonly profiles: VillageProfileService) {}

  @Get(':id/profile')
  async get(
    @Param('id', ParseIntPipe) id: number,
    @Res({ passthrough: true }) res: Response,
  ): Promise<VillageProfile> {
    const { profile, cached } = await this.profiles.get(id);
    // Set only on success, so a 404 is never kept by browsers or proxies. They may reuse a profile for as
    // long as the server cache does.
    res.setHeader('Cache-Control', `public, max-age=${PROFILE_CACHE_TTL_MS / 1000}`);
    // HIT/MISS shows whether the server cache answered; used by the load tests and handy when debugging.
    res.setHeader('X-Cache', cached ? 'HIT' : 'MISS');
    return profile;
  }
}

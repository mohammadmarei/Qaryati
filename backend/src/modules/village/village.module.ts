import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Village } from './entities/village.entity';
import { VillageName } from '../../village-names/village-name.entity';
import { Governorate } from '../../governorates/governorate.entity';
import { VillageController } from './village.controller';
import { VillageRepository } from './village.repository';
import { VillageService } from './village.service';

@Module({
  imports: [TypeOrmModule.forFeature([Village, VillageName, Governorate])],
  controllers: [VillageController],
  providers: [VillageRepository, VillageService],
  exports: [VillageService, VillageRepository],
})
export class VillageApiModule {}

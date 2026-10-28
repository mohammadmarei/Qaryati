import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Governorate } from '../../governorates/governorate.entity';
import { GovernorateController } from './governorate.controller';
import { GovernorateService } from './governorate.service';

@Module({
  imports: [TypeOrmModule.forFeature([Governorate])],
  controllers: [GovernorateController],
  providers: [GovernorateService],
})
export class GovernorateModule {}
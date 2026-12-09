import { Module } from '@nestjs/common';
import { CustomerAuthGuard } from './customer-auth.guard';
import { PublicController } from './public.controller';
import { PublicService } from './public.service';

@Module({
  controllers: [PublicController],
  providers: [PublicService, CustomerAuthGuard],
})
export class PublicModule {}

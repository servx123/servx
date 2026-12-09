import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { OutletsController } from './outlets.controller';
import { OutletsService } from './outlets.service';

@Module({
  imports: [AuthModule],
  controllers: [OutletsController],
  providers: [OutletsService],
})
export class OutletsModule {}

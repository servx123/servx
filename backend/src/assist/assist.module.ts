import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AssistController } from './assist.controller';
import { AssistService } from './assist.service';
import { GuestAssistController } from './guest-assist.controller';

@Module({
  imports: [AuthModule],
  controllers: [GuestAssistController, AssistController],
  providers: [AssistService],
})
export class AssistModule {}

import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MenuImportController } from './menu-import.controller';
import { MenuImportService } from './menu-import.service';

@Module({
  imports: [AuthModule],
  controllers: [MenuImportController],
  providers: [MenuImportService],
})
export class MenuImportModule {}

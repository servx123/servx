import { AutomationsModule } from './automations/automations.module';
import { GamesModule } from './games/games.module';
import { SudokuModule } from './sudoku/sudoku.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { GrowthModule } from './growth/growth.module';
import { AssistModule } from './assist/assist.module';
import { OrdersModule } from './orders/orders.module';
import { MenuImportModule } from './menu-import/menu-import.module';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { HealthModule } from './health/health.module';
import { MenuModule } from './menu/menu.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { OutletsModule } from './outlets/outlets.module';
import { PrismaModule } from './prisma/prisma.module';
import { PublicModule } from './public/public.module';
import { RealtimeModule } from './realtime/realtime.module';
import { StaffModule } from './staff/staff.module';
import { TablesModule } from './tables/tables.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    RealtimeModule,
    HealthModule,
    AuthModule,
    OutletsModule,
    OrganizationsModule,
    StaffModule,
    TablesModule,
    PublicModule,
    MenuModule,
    MenuImportModule,
    OrdersModule,
    AssistModule,
    GrowthModule,
    DashboardModule,
    GamesModule,
    SudokuModule,
    AutomationsModule,
  ],
})
export class AppModule {}

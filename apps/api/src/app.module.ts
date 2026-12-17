import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AccessGuard } from './common/access.guard';
import { AuditModule } from './common/audit.service';
import { Public } from './common/decorators';
import { config } from './config';
import { AccessModule } from './modules/access/access.controller';
import { AnnouncementsModule } from './modules/announcements/announcements.controller';
import { AnalyticsModule } from './modules/analytics/analytics.controller';
import { AuthModule } from './modules/auth/auth.module';
import { CondominiumsController } from './modules/condominiums/condominiums.controller';
import { CommunityModule } from './modules/community/community.controller';
import { GreenModule } from './modules/green/green.controller';
import { DashboardModule } from './modules/dashboard/dashboard.controller';
import { EnergyModule } from './modules/energy/energy.controller';
import { FilesModule } from './modules/files/files.controller';
import { FinanceModule } from './modules/finance/finance.module';
import { MaintenanceModule } from './modules/maintenance/maintenance.controller';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ParcelsModule } from './modules/parcels/parcels.controller';
import { PlatformModule } from './modules/platform/platform.controller';
import { ReservationsModule } from './modules/reservations/reservations.controller';
import { SmartChargeModule } from './modules/smartcharge/smartcharge.module';
import { PetsModule } from './modules/pets/pets.controller';
import { UnitsModule } from './modules/units/units.module';
import { UsersController } from './modules/users/users.controller';
import { PrismaModule, PrismaService } from './prisma/prisma.service';

@Controller('health')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', service: 'condominio360-api', time: new Date().toISOString() };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [config] }),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        secret: cfg.get<string>('jwt.accessSecret'),
        signOptions: { expiresIn: cfg.get<string>('jwt.accessTtl') as never },
      }),
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    PrismaModule,
    AuditModule,
    NotificationsModule,
    AuthModule,
    FinanceModule,
    UnitsModule,
    ReservationsModule,
    CommunityModule,
    GreenModule,
    AccessModule,
    ParcelsModule,
    MaintenanceModule,
    AnnouncementsModule,
    FilesModule,
    DashboardModule,
    EnergyModule,
    AnalyticsModule,
    PlatformModule,
    SmartChargeModule,
    PetsModule,
  ],
  controllers: [HealthController, CondominiumsController, UsersController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AccessGuard },
  ],
})
export class AppModule {}

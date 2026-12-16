import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsString } from 'class-validator';
import { CurrentUser, NoCondominium } from '../../common/decorators';
import type { AuthUser } from '../../common/context';
import { AuditService } from '../../common/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

class RegisterDeviceDto {
  @IsString() token: string;
  @IsIn(['ios', 'android', 'web']) platform: 'ios' | 'android' | 'web';
}

@ApiTags('notifications')
@ApiBearerAuth()
@NoCondominium()
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  @Post('read-all')
  async readAll(@CurrentUser() user: AuthUser) {
    await this.prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }

  @Post(':id/read')
  async read(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const r = await this.prisma.notification.updateMany({
      where: { id, userId: user.id },
      data: { readAt: new Date() },
    });
    if (r.count === 0) throw new NotFoundException();
    return { ok: true };
  }

  @Post('devices')
  async register(@CurrentUser() user: AuthUser, @Body() dto: RegisterDeviceDto) {
    await this.prisma.deviceToken.upsert({
      where: { token: dto.token },
      create: { token: dto.token, platform: dto.platform, userId: user.id },
      update: { userId: user.id, platform: dto.platform },
    });
    return { ok: true };
  }

  /** Al cerrar sesión: el teléfono deja de recibir avisos. Sólo borra tokens del propio usuario; si el token
   * es de otro o no existe, responde 204 igual (no revela nada). */
  @Delete('devices/:token')
  @HttpCode(204)
  async unregister(@CurrentUser() user: AuthUser, @Param('token') token: string) {
    await this.prisma.deviceToken.deleteMany({ where: { token, userId: user.id } });
  }

  /** Aviso de prueba a los teléfonos del propio usuario (sin destinatario configurable). */
  @Post('test')
  async test(@CurrentUser() user: AuthUser) {
    const devices = await this.prisma.deviceToken.count({ where: { userId: user.id } });
    await this.notifications.toUsers([user.id], {
      title: 'Prueba de avisos · CONDOMINIO 360',
      body: 'Si ves este aviso, las notificaciones llegan a este teléfono.',
      data: { screen: 'announcements' },
    });
    await this.audit.log({ userId: user.id }, 'PUSH_TEST_SENT', 'User', user.id, { devices });
    return { devices };
  }
}

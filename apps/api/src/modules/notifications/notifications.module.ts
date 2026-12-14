import { Global, Module } from '@nestjs/common';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

/** Módulo global: tiempo real + notificaciones, disponible para todos los dominios. */
@Global()
@Module({
  controllers: [NotificationsController],
  providers: [RealtimeGateway, NotificationsService],
  exports: [RealtimeGateway, NotificationsService],
})
export class NotificationsModule {}

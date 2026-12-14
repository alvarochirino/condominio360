import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { REALTIME_NAMESPACE } from '@condominio360/shared';
import type { Server, Socket } from 'socket.io';
import { PrismaService } from '../../prisma/prisma.service';
import type { JwtPayload } from '../../common/access.guard';

/**
 * Tiempo real (Socket.IO). El cliente se conecta a /realtime con { auth: { token } }.
 * Salas: condo:<condominiumId> y user:<userId>.
 */
@WebSocketGateway({ namespace: REALTIME_NAMESPACE, cors: { origin: true, credentials: true } })
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger('Realtime');
  @WebSocketServer() server: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ??
        String(client.handshake.headers.authorization ?? '').replace('Bearer ', '');
      const payload = await this.jwt.verifyAsync<JwtPayload>(token);
      const memberships = await this.prisma.membership.findMany({
        where: { userId: payload.sub, active: true },
        select: { condominiumId: true },
      });
      await client.join(`user:${payload.sub}`);
      for (const m of memberships) await client.join(`condo:${m.condominiumId}`);
      client.data.userId = payload.sub;
    } catch {
      this.logger.debug('Conexión rechazada: token inválido');
      client.disconnect(true);
    }
  }

  toCondominium(condominiumId: string, event: string, payload: unknown) {
    this.server?.to(`condo:${condominiumId}`).emit(event, payload);
  }

  toUser(userId: string, event: string, payload: unknown) {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }
}

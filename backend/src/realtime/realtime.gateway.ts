import { OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { SESSION_COOKIE } from '../auth/cookie.util';

function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

// Only the frontend may open a live connection, because it carries the staff cookie.
@WebSocketGateway({
  cors: {
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      const allowed = (process.env.FRONTEND_URL ?? 'http://localhost:3000').replace(/\/$/, '');
      callback(null, !origin || origin === allowed);
    },
    credentials: true,
  },
})
export class RealtimeGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  constructor(private readonly jwt: JwtService) {}

  // Each staff connection joins its own restaurant's room, found from the session cookie.
  async handleConnection(client: Socket) {
    const token = readCookie(client.handshake.headers.cookie, SESSION_COOKIE);
    if (!token) {
      client.disconnect(true);
      return;
    }
    try {
      const payload = await this.jwt.verifyAsync<{ orgId: string }>(token);
      client.join(`org:${payload.orgId}`);
    } catch {
      client.disconnect(true);
    }
  }

  // Tells the restaurant's open screens to reload. The message carries no order data.
  notify(orgId: string) {
    this.server.to(`org:${orgId}`).emit('changed');
  }
}

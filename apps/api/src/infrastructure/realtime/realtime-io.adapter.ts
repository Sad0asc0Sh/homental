import type { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { Server, ServerOptions } from 'socket.io';

export const SOCKET_MESSAGE_LIMIT_BYTES = 16 * 1024;

export class RealtimeIoAdapter extends IoAdapter {
  constructor(app: INestApplicationContext, private readonly origins: string[]) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const serverOptions: Partial<ServerOptions> = {
      ...options,
      maxHttpBufferSize: SOCKET_MESSAGE_LIMIT_BYTES,
      cors: { origin: this.origins, credentials: true },
      allowRequest: (request, callback) => {
        const origin = request.headers.origin;
        callback(null, origin === undefined || this.origins.includes(origin));
      },
    };
    return super.createIOServer(port, serverOptions);
  }
}

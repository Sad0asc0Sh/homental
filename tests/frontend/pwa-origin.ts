import { once } from 'node:events';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';

export const privatePath = '/api/phase13b1-private-fixture';

export async function startPwaOrigin(portal: string) {
  const { hostname, port } = new URL(portal);
  // A real same-origin endpoint works with service workers in both browser engines.
  const server = createServer((incoming, outgoing) => {
    if (incoming.url === privatePath) {
      const account = incoming.headers.authorization === 'Bearer first-fixture' ? 'first' : 'second';
      outgoing.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      outgoing.end(JSON.stringify({ account }));
      return;
    }

    const proxy = request({ hostname, port, path: incoming.url, method: incoming.method, headers: incoming.headers },
      (response) => {
        outgoing.writeHead(response.statusCode ?? 502, response.headers);
        response.pipe(outgoing);
      });
    proxy.on('error', () => {
      if (outgoing.headersSent) {
        outgoing.destroy();
        return;
      }
      outgoing.writeHead(502).end();
    });
    incoming.pipe(proxy);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: 'http://127.0.0.1:' + (server.address() as AddressInfo).port,
    async close() {
      const closed = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await closed;
    },
  };
}

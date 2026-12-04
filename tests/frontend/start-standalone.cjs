const { cpSync } = require('node:fs');
const path = require('node:path');

const [portal, port] = process.argv.slice(2);
if (portal !== 'customer' && portal !== 'partners') {
  throw new Error('Expected a customer or partners portal');
}

const workspace = path.resolve(__dirname, '../../apps', portal);
const standalone = path.join(workspace, '.next', 'standalone', 'apps', portal);
// Next.js standalone does not copy the static and public directories.
cpSync(path.join(workspace, '.next', 'static'), path.join(standalone, '.next', 'static'), { recursive: true });
cpSync(path.join(workspace, 'public'), path.join(standalone, 'public'), { recursive: true });

process.env.HOSTNAME = '127.0.0.1';
process.env.PORT = port;
require(path.join(standalone, 'server.js'));

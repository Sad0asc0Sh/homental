import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { Logger } from '@nestjs/common';
import { AppConfigService } from '@config/app-config.service';
import { EnvironmentConfigurationError, loadEnv } from '@config/env.schema';
import { bootstrap } from './bootstrap/bootstrap';

dotenv.config();
dotenv.config({ path: resolve(__dirname, '../../../.env') });

async function main(): Promise<void> {
  loadEnv();
  const app = await bootstrap();
  const config = app.get(AppConfigService);
  await app.listen(config.port);
  const url = `http://localhost:${config.port}`;
  const docs = config.enableSwagger ? ` — docs: ${url}/docs` : '';
  new Logger('Bootstrap').log(`🚀 Homental API ready on ${url}${docs}`);
}

main().catch((error: unknown) => {
  const message = error instanceof EnvironmentConfigurationError
    ? error.message
    : 'Homental API could not start. Check database, Redis and listener configuration.';
  new Logger('Bootstrap').error(message);
  process.exit(1);
});

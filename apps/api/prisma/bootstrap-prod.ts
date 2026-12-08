import { PrismaClient } from '@prisma/client';
import { loadBootstrapEnv } from '../src/config/env.schema';
import { PLATFORM_WALLET_OWNER_ID } from '../src/modules/wallet-escrow/wallet-escrow.constants';
import { platformConfigs, serviceDefinitions } from './seed';

/** Fill missing essentials without overwriting operational configuration or accounts. */
export async function bootstrapEssentials(prisma: PrismaClient, adminPhone?: string) {
  await prisma.$transaction(async (tx) => {
    await tx.wallet.createMany({
      data: { ownerType: 'PLATFORM', ownerId: PLATFORM_WALLET_OWNER_ID }, skipDuplicates: true,
    });
    await tx.platformConfig.createMany({ data: platformConfigs, skipDuplicates: true });
    await tx.serviceDefinition.createMany({ data: serviceDefinitions, skipDuplicates: true });

    if (!adminPhone) return;
    // Serialize initial administrator provisioning across concurrent bootstrap runs.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(721842, 1)`;
    if (await tx.user.findFirst({ where: { role: 'SUPER_ADMIN' }, select: { id: true } })) return;
    if (await tx.user.findUnique({ where: { phone: adminPhone }, select: { id: true } })) {
      throw new Error('BOOTSTRAP_SUPER_ADMIN_PHONE belongs to an existing account.');
    }
    await tx.user.create({ data: { phone: adminPhone, role: 'SUPER_ADMIN', status: 'ACTIVE' } });
  });
}

async function main() {
  const env = loadBootstrapEnv();
  const prisma = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
  try {
    await bootstrapEssentials(prisma, env.BOOTSTRAP_SUPER_ADMIN_PHONE);
    console.log('Homental platform essentials provisioned.');
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}

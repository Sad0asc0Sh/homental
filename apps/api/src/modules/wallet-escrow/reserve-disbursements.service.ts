import { BadRequestException, ConflictException, ForbiddenException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { Prisma, type WalletOwnerType } from '@prisma/client';
import type { AuthenticatedUser } from '@common/types/authenticated-user';
import { PrismaService } from '@infra/prisma/prisma.service';
import { type DisburseReserveDto, positiveToman } from './dto/payout.dto';
import { PLATFORM_WALLET_OWNER_ID } from './wallet-escrow.constants';

type Db = Prisma.TransactionClient;
interface PayoutTarget {
  ownerId: string;
  ownerType: WalletOwnerType;
  orderId?: string;
  b2bSupplyOrderId?: string;
  eligible: boolean;
  limit?: bigint;
}

@Injectable()
export class ReserveDisbursementsService {
  constructor(private readonly prisma: PrismaService) {}

  async disburse(actor: AuthenticatedUser, dto: DisburseReserveDto) {
    if (actor.role !== 'SUPER_ADMIN') throw new ForbiddenException();
    const amount = positiveToman(dto.amount);
    const note = dto.noteFa.trim();
    if (!note) throw new BadRequestException('توضیح پرداخت الزامی است.');
    const warranty = dto.type === 'WARRANTY_CLAIM';
    const bucket = warranty ? 'restrictedReserve' : 'restrictedFulfillment';
    const type = warranty ? 'RESERVE_DISBURSEMENT' : 'FULFILLMENT_DISBURSEMENT';
    const key = `disbursement:${dto.type}:${dto.targetId}`;
    return this.prisma.$transaction(async (db) => {
      const target = warranty ? await this.warrantyTarget(db, dto.targetId) : await this.fulfillmentTarget(db, dto.targetId);
      const prior = await db.walletTransaction.findUnique({ where: { idempotencyKey: `${key}:debit` } });
      if (prior) {
        if (prior.amount !== -amount || prior.description !== note) throw new ConflictException('این پرداخت قبلاً ثبت شده است.');
        return { id: prior.id, type: dto.type, targetId: dto.targetId, amount };
      }
      if (!target.eligible) throw new ConflictException('این پرونده شرایط پرداخت را ندارد.');
      if (target.limit !== undefined && amount > target.limit) throw new ConflictException('مبلغ از هزینه ارسال ثبت‌شده بیشتر است.');

      const [platform, recipient] = await Promise.all([
        db.wallet.findUnique({ where: { ownerType_ownerId: { ownerType: 'PLATFORM', ownerId: PLATFORM_WALLET_OWNER_ID } } }),
        db.wallet.findUnique({ where: { ownerType_ownerId: { ownerType: target.ownerType, ownerId: target.ownerId } } }),
      ]);
      if (!platform || !recipient) throw new InternalServerErrorException('کیف پول پرداخت یا دریافت یافت نشد.');
      const walletIds = [platform.id, recipient.id].map((id) => Prisma.sql`${id}::uuid`);
      await db.$queryRaw`SELECT "id" FROM "Wallet" WHERE "id" IN (${Prisma.join(walletIds)}) ORDER BY "id" FOR UPDATE`;
      const [debited] = await db.wallet.updateManyAndReturn({
        where: { id: platform.id, [bucket]: { gte: amount } }, data: { [bucket]: { decrement: amount } },
      });
      if (!debited) throw new ConflictException('موجودی ذخیره برای این پرداخت کافی نیست.');
      const credited = await db.wallet.update({ where: { id: recipient.id }, data: { balance: { increment: amount } }, select: { balance: true } });
      const posting = { type, orderId: target.orderId, b2bSupplyOrderId: target.b2bSupplyOrderId, description: note } as const;
      const metadata = { actorUserId: actor.id, source: dto.type, targetId: dto.targetId, reserveBucket: bucket };
      const debit = await db.walletTransaction.create({ data: {
        ...posting, walletId: platform.id, amount: -amount, balanceAfter: debited[bucket],
        idempotencyKey: `${key}:debit`, metadata: { ...metadata, bucket },
      } });
      await db.walletTransaction.create({ data: {
        ...posting, walletId: recipient.id, amount, balanceAfter: credited.balance,
        idempotencyKey: `${key}:credit`, metadata: { ...metadata, bucket: 'balance' },
      } });
      if (warranty) {
        await db.warrantyClaim.update({ where: { id: dto.targetId }, data: { status: 'RESOLVED', resolvedAt: new Date() } });
      }
      return { id: debit.id, type: dto.type, targetId: dto.targetId, amount };
    });
  }

  private async warrantyTarget(db: Db, id: string): Promise<PayoutTarget> {
    await db.$queryRaw`SELECT "id" FROM "WarrantyClaim" WHERE "id" = ${id}::uuid FOR UPDATE`;
    const claim = await db.warrantyClaim.findUnique({ where: { id }, select: {
      status: true, warranty: { select: { orderId: true, order: { select: { customerId: true } } } },
    } });
    if (!claim) throw new NotFoundException('درخواست گارانتی یافت نشد.');
    return { ownerId: claim.warranty.order.customerId, ownerType: 'CUSTOMER', orderId: claim.warranty.orderId, eligible: claim.status === 'APPROVED' };
  }

  private async fulfillmentTarget(db: Db, id: string): Promise<PayoutTarget> {
    await db.$queryRaw`SELECT "id" FROM "SupplyFulfillment" WHERE "id" = ${id}::uuid FOR UPDATE`;
    const fulfillment = await db.supplyFulfillment.findUnique({ where: { id }, select: {
      status: true, freightCost: true, orderId: true, b2bSupplyOrderId: true, seller: { select: { userId: true } },
      order: { select: { escrowPosition: { select: { status: true } } } },
      b2bSupplyOrder: { select: { escrowPosition: { select: { status: true } } } },
    } });
    if (!fulfillment) throw new NotFoundException('محموله یافت نشد.');
    const escrow = fulfillment.order?.escrowPosition ?? fulfillment.b2bSupplyOrder?.escrowPosition;
    return { ownerId: fulfillment.seller.userId, ownerType: 'SELLER', orderId: fulfillment.orderId ?? undefined,
      b2bSupplyOrderId: fulfillment.b2bSupplyOrderId ?? undefined, limit: fulfillment.freightCost,
      eligible: fulfillment.status === 'DELIVERED' && escrow?.status === 'SETTLED' };
  }
}

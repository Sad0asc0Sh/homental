import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '@common/types/authenticated-user';
import { normalizeIranIban } from '@common/utils/iran-iban.util';
import { PrismaService } from '@infra/prisma/prisma.service';
import { type CreateWithdrawalDto, type ListWithdrawalsDto, type ReviewWithdrawalDto, positiveToman } from './dto/payout.dto';
import { personalWalletOwner } from './personal-wallet-owner';

@Injectable()
export class WithdrawalsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(actor: AuthenticatedUser, dto: CreateWithdrawalDto) {
    const owner = personalWalletOwner(actor);
    const amount = positiveToman(dto.amount);
    const iban = normalizeIranIban(dto.iban);
    return this.prisma.$transaction(async (db) => {
      const wallet = await db.wallet.findUnique({ where: { ownerType_ownerId: owner }, select: { id: true } });
      if (!wallet) throw new NotFoundException('کیف پول یافت نشد.');
      await db.$queryRaw`SELECT "id" FROM "Wallet" WHERE "id" = ${wallet.id}::uuid FOR UPDATE`;
      const prior = await db.withdrawalRequest.findUnique({ where: {
        userId_idempotencyKey: { userId: actor.id, idempotencyKey: dto.idempotencyKey },
      } });
      if (prior) {
        if (prior.walletId === wallet.id && prior.amount === amount && prior.iban === iban && prior.accountHolderName === dto.accountHolderName) return prior;
        throw new ConflictException('شناسه یکتای درخواست برداشت قبلاً استفاده شده است.');
      }
      const [debited] = await db.wallet.updateManyAndReturn({
        where: { id: wallet.id, balance: { gte: amount } }, data: { balance: { decrement: amount } }, select: { balance: true },
      });
      if (!debited) throw new ConflictException('موجودی قابل برداشت کافی نیست.');
      const request = await db.withdrawalRequest.create({ data: {
        walletId: wallet.id, userId: actor.id, amount, iban, accountHolderName: dto.accountHolderName, idempotencyKey: dto.idempotencyKey,
      } });
      await db.walletTransaction.create({ data: {
        walletId: wallet.id, amount: -amount, balanceAfter: debited.balance, type: 'WITHDRAWAL_HOLD',
        idempotencyKey: `withdrawal:${request.id}:hold`, metadata: { withdrawalRequestId: request.id },
      } });
      return request;
    });
  }

  async listMine(actor: AuthenticatedUser, query: ListWithdrawalsDto) {
    const owner = personalWalletOwner(actor);
    const where = { userId: actor.id, status: query.status, wallet: owner };
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const [items, total] = await Promise.all([
      this.prisma.withdrawalRequest.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit, skip: (page - 1) * limit }),
      this.prisma.withdrawalRequest.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async listAll(actor: AuthenticatedUser, query: ListWithdrawalsDto) {
    if (actor.role !== 'SUPER_ADMIN') throw new ForbiddenException();
    const where: Prisma.WithdrawalRequestWhereInput = { status: query.status };
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const [items, total] = await Promise.all([
      this.prisma.withdrawalRequest.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit, skip: (page - 1) * limit,
        include: { user: { select: { phone: true, firstName: true, lastName: true, role: true } } } }),
      this.prisma.withdrawalRequest.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async review(actor: AuthenticatedUser, id: string, dto: ReviewWithdrawalDto) {
    if (actor.role !== 'SUPER_ADMIN') throw new ForbiddenException();
    const { status } = dto;
    const note = dto.reviewNoteFa?.trim();
    const reference = dto.referenceCode?.trim();
    if ((status === 'PAID' && !reference) || (status !== 'PAID' && reference)) {
      throw new BadRequestException('ثبت شناسه پرداخت برای برداشت پرداخت‌شده الزامی است.');
    }
    if (status === 'REJECTED' && !note) throw new BadRequestException('دلیل رد برداشت الزامی است.');

    return this.prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT "id" FROM "WithdrawalRequest" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const current = await db.withdrawalRequest.findUnique({ where: { id } });
      if (!current) throw new NotFoundException('درخواست برداشت یافت نشد.');
      if (current.status === status && (!reference || current.referenceCode === reference) && (!note || current.reviewNoteFa === note)) return current;
      const allowed = status === 'APPROVED' ? current.status === 'PENDING'
        : status === 'PAID' ? current.status === 'APPROVED'
          : status === 'REJECTED' && (current.status === 'PENDING' || current.status === 'APPROVED');
      if (!allowed) throw new ConflictException('تغییر وضعیت این درخواست برداشت مجاز نیست.');
      const updated = await db.withdrawalRequest.update({ where: { id }, data: {
        status, reviewedByUserId: actor.id, reviewedAt: new Date(), reviewNoteFa: note ?? current.reviewNoteFa,
        referenceCode: reference,
      } });
      if (status === 'REJECTED') {
        const wallet = await db.wallet.update({ where: { id: current.walletId }, data: { balance: { increment: current.amount } }, select: { balance: true } });
        await db.walletTransaction.create({ data: {
          walletId: current.walletId, amount: current.amount, balanceAfter: wallet.balance, type: 'WITHDRAWAL_REFUND',
          idempotencyKey: `withdrawal:${id}:refund`, metadata: { withdrawalRequestId: id, reviewedByUserId: actor.id },
        } });
      }
      return updated;
    });
  }
}

import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '@common/types/authenticated-user';
import { normalizeIranPhone } from '@common/utils/phone.util';
import { PrismaService } from '@infra/prisma/prisma.service';
import type { CreateSellerDto, ListSellersDto, UpdateSellerStatusDto } from './dto/admin-sellers.dto';

const SELLER_INCLUDE = {
  user: { select: { phone: true, status: true } },
  city: { select: { nameFa: true } },
  branch: { select: { nameFa: true } },
} satisfies Prisma.SellerProfileInclude;

@Injectable()
export class AdminSellersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(actor: AuthenticatedUser, query: ListSellersDto) {
    if (actor.role !== 'SUPER_ADMIN') throw new ForbiddenException();
    const where = { status: query.status };
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const [items, total] = await Promise.all([
      this.prisma.sellerProfile.findMany({ where, include: SELLER_INCLUDE, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit }),
      this.prisma.sellerProfile.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async create(actor: AuthenticatedUser, dto: CreateSellerDto) {
    if (actor.role !== 'SUPER_ADMIN') throw new ForbiddenException();
    const phone = normalizeIranPhone(dto.phone);
    return this.prisma.$transaction(async (db) => {
      const branch = await db.branch.findFirst({ where: { id: dto.branchId, isActive: true, city: { isActive: true } }, select: { cityId: true } });
      if (!branch) throw new BadRequestException('شعبه فعال برای ثبت فروشنده یافت نشد.');
      const account = await db.user.create({ data: { phone, role: 'SELLER', status: 'SUSPENDED' } });
      const seller = await db.sellerProfile.create({ data: {
        userId: account.id, phone, cityId: branch.cityId, branchId: dto.branchId,
        shopNameFa: dto.shopNameFa, addressFa: dto.addressFa, lat: dto.lat, lng: dto.lng,
      }, include: SELLER_INCLUDE });
      await db.wallet.create({ data: { ownerType: 'SELLER', ownerId: account.id } });
      return seller;
    });
  }

  async updateStatus(actor: AuthenticatedUser, id: string, status: UpdateSellerStatusDto['status']) {
    if (actor.role !== 'SUPER_ADMIN') throw new ForbiddenException();
    return this.prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT "id" FROM "SellerProfile" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const seller = await db.sellerProfile.findUnique({ where: { id }, select: { userId: true } });
      if (!seller) throw new NotFoundException('فروشنده یافت نشد.');
      await db.user.update({ where: { id: seller.userId, role: 'SELLER' }, data: { status: status === 'APPROVED' ? 'ACTIVE' : 'SUSPENDED' } });
      if (status === 'SUSPENDED') {
        await db.refreshSession.updateMany({ where: { userId: seller.userId, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      return db.sellerProfile.update({ where: { id }, data: { status }, include: SELLER_INCLUDE });
    });
  }
}

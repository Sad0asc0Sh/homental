import { ForbiddenException } from '@nestjs/common';
import type { AuthenticatedUser } from '@common/types/authenticated-user';

export function personalWalletOwner(actor: AuthenticatedUser) {
  switch (actor.role) {
    case 'CUSTOMER':
    case 'TECHNICIAN':
    case 'SELLER': return { ownerType: actor.role, ownerId: actor.id };
    case 'BRANCH_ADMIN':
      if (actor.branchId) return { ownerType: 'BRANCH' as const, ownerId: actor.branchId };
      throw new ForbiddenException('کیف پول شعبه برای این حساب در دسترس نیست.');
    default: throw new ForbiddenException('کیف پول شخصی برای این حساب در دسترس نیست.');
  }
}

import { BadRequestException, Body, Controller, ForbiddenException, Get, Post, Query, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { UserRole, WalletOwnerType } from '@prisma/client';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '@common/types/authenticated-user';
import { AppConfigService } from '@config/app-config.service';
import { toPersonalPosting, WalletEscrowService } from './wallet-escrow.service';
import { ListWalletTransactionsDto, TopUpDto } from './dto/wallet.dto';
import { personalWalletOwner } from './personal-wallet-owner';

@UseGuards(JwtAuthGuard)
@Controller('wallet')
export class WalletController {
  constructor(
    private readonly walletEscrowService: WalletEscrowService,
    private readonly config: AppConfigService,
  ) {}

  @Get('me')
  async me(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: ListWalletTransactionsDto,
  ) {
    const owner = personalWalletOwner(actor);
    return this.walletEscrowService.getMyWallet(owner.ownerId, owner.ownerType, query.page, query.limit);
  }

  @Post('topup')
  async topUp(@CurrentUser() actor: AuthenticatedUser, @Body() dto: TopUpDto) {
    // MVP self-topup stub (payment-gateway integration lands later).
    // SUPER_ADMIN may adjust any wallet via ownerType/ownerId.
    const role = actor.role;
    if (role !== UserRole.SUPER_ADMIN && role !== UserRole.CUSTOMER && role !== UserRole.TECHNICIAN) throw new ForbiddenException();
    if (!this.config.allowLocalProviders) {
      throw new ServiceUnavailableException('درگاه شارژ کیف پول در دسترس نیست.');
    }
    const ownerType = role === UserRole.SUPER_ADMIN ? dto.ownerType ?? WalletOwnerType.CUSTOMER : role;
    const ownerId = role === UserRole.SUPER_ADMIN && dto.ownerId ? dto.ownerId : actor.id;
    const amount = BigInt(dto.amount);
    if (amount > 9_223_372_036_854_775_807n) {
      throw new BadRequestException('مبلغ شارژ از سقف مجاز بیشتر است.');
    }

    return toPersonalPosting(await this.walletEscrowService.topUp({
      ownerType,
      ownerId,
      amount,
      idempotencyKey: dto.idempotencyKey,
      description: 'شارژ کیف پول (درگاه پرداخت — استاب MVP)',
    }));
  }
}

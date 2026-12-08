import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Roles } from '@common/decorators/roles.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';
import { RolesGuard } from '@common/guards/roles.guard';
import type { AuthenticatedUser } from '@common/types/authenticated-user';
import { DisburseReserveDto, ListWithdrawalsDto, ReviewWithdrawalDto } from './dto/payout.dto';
import { ReserveDisbursementsService } from './reserve-disbursements.service';
import { WalletEscrowService } from './wallet-escrow.service';
import { WithdrawalsService } from './withdrawals.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
@Controller('admin/finance')
export class AdminFinanceController {
  constructor(
    private readonly walletEscrowService: WalletEscrowService,
    private readonly withdrawals: WithdrawalsService,
    private readonly reserveDisbursements: ReserveDisbursementsService,
  ) {}

  @Get('summary')
  async summary() {
    return this.walletEscrowService.getFinanceSummary();
  }

  @Get('withdrawals')
  listWithdrawals(@CurrentUser() actor: AuthenticatedUser, @Query() query: ListWithdrawalsDto) {
    return this.withdrawals.listAll(actor, query);
  }

  @Patch('withdrawals/:id')
  reviewWithdrawal(@CurrentUser() actor: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewWithdrawalDto) {
    return this.withdrawals.review(actor, id, dto);
  }

  @Post('reserve-disburse')
  disburse(@CurrentUser() actor: AuthenticatedUser, @Body() dto: DisburseReserveDto) {
    return this.reserveDisbursements.disburse(actor, dto);
  }
}

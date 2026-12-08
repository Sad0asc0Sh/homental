import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { Roles } from '@common/decorators/roles.decorator';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';
import { RolesGuard } from '@common/guards/roles.guard';
import type { AuthenticatedUser } from '@common/types/authenticated-user';
import { CreateWithdrawalDto, ListWithdrawalsDto } from './dto/payout.dto';
import { WithdrawalsService } from './withdrawals.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER', 'TECHNICIAN', 'SELLER', 'BRANCH_ADMIN')
@Controller('wallet/withdrawals')
export class WithdrawalsController {
  constructor(private readonly withdrawals: WithdrawalsService) {}

  @Post()
  create(@CurrentUser() actor: AuthenticatedUser, @Body() dto: CreateWithdrawalDto) {
    return this.withdrawals.create(actor, dto);
  }

  @Get('me')
  listMine(@CurrentUser() actor: AuthenticatedUser, @Query() query: ListWithdrawalsDto) {
    return this.withdrawals.listMine(actor, query);
  }
}

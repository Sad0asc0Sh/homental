import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { Roles } from '@common/decorators/roles.decorator';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';
import { RolesGuard } from '@common/guards/roles.guard';
import type { AuthenticatedUser } from '@common/types/authenticated-user';
import { AdminSellersService } from './admin-sellers.service';
import { CreateSellerDto, ListSellersDto, UpdateSellerStatusDto } from './dto/admin-sellers.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER_ADMIN')
@Controller('admin/sellers')
export class AdminSellersController {
  constructor(private readonly sellers: AdminSellersService) {}

  @Get()
  list(@CurrentUser() actor: AuthenticatedUser, @Query() query: ListSellersDto) {
    return this.sellers.list(actor, query);
  }

  @Post()
  create(@CurrentUser() actor: AuthenticatedUser, @Body() dto: CreateSellerDto) {
    return this.sellers.create(actor, dto);
  }

  @Patch(':id')
  updateStatus(@CurrentUser() actor: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSellerStatusDto) {
    return this.sellers.updateStatus(actor, id, dto.status);
  }
}

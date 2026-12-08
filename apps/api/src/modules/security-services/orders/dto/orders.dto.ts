import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { OrderState, SupplyMode, UrgencyLevel, ServiceKey } from '@prisma/client';
import { SliderSelectionDto } from '../../pricing/dto/slider-selection.dto';

export class CreateOrderItemDto {
  @IsIn(Object.values(ServiceKey))
  serviceKey!: ServiceKey;

  @IsOptional()
  @IsIn(Object.values(SupplyMode))
  supplyMode?: SupplyMode;

  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}

export class CreateOrderDto extends SliderSelectionDto {
  @IsUUID()
  addressId!: string;

  @IsOptional()
  @IsUUID()
  securityProfileId?: string;

  @IsOptional()
  @IsUUID()
  propertyId?: string;

  @IsOptional()
  @IsIn(Object.values(UrgencyLevel))
  urgency?: UrgencyLevel;

  @IsOptional()
  @IsIn(Object.values(SupplyMode))
  supplyMode?: SupplyMode;

  @IsArray()
  @ArrayNotEmpty({ message: 'حداقل یک سرویس برای ثبت سفارش لازم است.' })
  @ArrayMaxSize(Object.values(ServiceKey).length)
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items!: CreateOrderItemDto[];
}

export class SubmitOrderDto extends SliderSelectionDto {}

export class UpdateOrderPropertyDto {
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  propertyId?: string | null;
}

export class AssignTechnicianDto {
  @IsUUID()
  technicianUserId!: string;
}

export class InspectionScopeDto {
  @IsBoolean()
  matchesFrozenScope!: boolean;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  revision!: number;
}

export class CancelOrderDto {
  @IsOptional()
  @IsString()
  @Length(0, 300)
  reason?: string;
}

const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;

export class OpenDisputeDto {
  @Transform(trim)
  @IsString()
  @Length(1, 1000)
  reasonFa!: string;
}

export class ResolveDisputeDto {
  @IsIn(['COMPLETED_WARRANTY_ACTIVE', 'CANCELLED'])
  outcome!: 'COMPLETED_WARRANTY_ACTIVE' | 'CANCELLED';

  @Transform(trim)
  @IsString()
  @Length(1, 1000)
  resolutionNoteFa!: string;

  @ValidateIf((dto: ResolveDisputeDto, value) => dto.outcome === 'COMPLETED_WARRANTY_ACTIVE' || value !== undefined)
  @Matches(/^\d{6}$/)
  handoverOtp?: string;

  @ValidateIf((_dto, value) => value !== undefined)
  @Matches(/^(0|[1-9]\d{0,18})$/)
  technicianPayout?: string;
}

export class ListOrdersDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsIn(Object.values(OrderState))
  state?: OrderState;
}

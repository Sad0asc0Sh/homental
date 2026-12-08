import { BadRequestException } from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsString, IsUUID, Length, Matches, Max, Min, ValidateIf } from 'class-validator';
import { WithdrawalStatus } from '@prisma/client';

const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;

export function positiveToman(value: string): bigint {
  if (!/^[1-9]\d{0,18}$/.test(value)) throw new BadRequestException('مبلغ باید به تومان و بزرگ‌تر از صفر باشد.');
  const amount = BigInt(value);
  if (amount > 9_223_372_036_854_775_807n) throw new BadRequestException('مبلغ از سقف مجاز بیشتر است.');
  return amount;
}

export class CreateWithdrawalDto {
  @Matches(/^[1-9]\d{0,18}$/)
  amount!: string;

  @IsString()
  @Length(26, 48)
  iban!: string;

  @Transform(trim)
  @IsString()
  @Length(2, 120)
  accountHolderName!: string;

  @Transform(trim)
  @IsString()
  @Length(6, 100)
  idempotencyKey!: string;
}

export class ListWithdrawalsDto {
  @ValidateIf((_dto, value) => value !== undefined)
  @IsIn(Object.values(WithdrawalStatus))
  status?: WithdrawalStatus;

  @ValidateIf((_dto, value) => value !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ValidateIf((_dto, value) => value !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class ReviewWithdrawalDto {
  @IsIn(['APPROVED', 'PAID', 'REJECTED'])
  status!: 'APPROVED' | 'PAID' | 'REJECTED';

  @ValidateIf((dto: ReviewWithdrawalDto, value) => dto.status === 'REJECTED' || value !== undefined)
  @Transform(trim)
  @IsString()
  @Length(1, 1000)
  reviewNoteFa?: string;

  @ValidateIf((dto: ReviewWithdrawalDto, value) => dto.status === 'PAID' || value !== undefined)
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  referenceCode?: string;
}

export class DisburseReserveDto {
  @IsIn(['WARRANTY_CLAIM', 'LOGISTICS'])
  type!: 'WARRANTY_CLAIM' | 'LOGISTICS';

  @IsUUID()
  targetId!: string;

  @Matches(/^[1-9]\d{0,18}$/)
  amount!: string;

  @Transform(trim)
  @IsString()
  @Length(1, 1000)
  noteFa!: string;
}

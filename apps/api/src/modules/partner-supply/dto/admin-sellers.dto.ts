import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import { SellerStatus } from '@prisma/client';

const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;

export class CreateSellerDto {
  @IsString()
  @Length(10, 25)
  phone!: string;

  @Transform(trim)
  @IsString()
  @Length(2, 120)
  shopNameFa!: string;

  @Transform(trim)
  @IsString()
  @Length(5, 500)
  addressFa!: string;

  @IsUUID()
  branchId!: string;

  @IsNumber()
  @IsLatitude()
  lat!: number;

  @IsNumber()
  @IsLongitude()
  lng!: number;
}

export class ListSellersDto {
  @IsOptional()
  @IsIn(Object.values(SellerStatus))
  status?: SellerStatus;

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
}

export class UpdateSellerStatusDto {
  @IsIn(['APPROVED', 'SUSPENDED'])
  status!: 'APPROVED' | 'SUSPENDED';
}

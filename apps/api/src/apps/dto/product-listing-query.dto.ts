import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  APP_STORE_LOCALIZATION_IDS,
  AppStoreLocalization,
  COUNTRY_PATTERN,
  Store,
  STORES,
} from '@asobeast/shared';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  Matches,
} from 'class-validator';

export class ProductListingQueryDto {
  @ApiProperty({ enum: STORES })
  @IsIn(STORES)
  store!: Store;

  @ApiProperty({ example: '1044867788' })
  @IsString()
  @Matches(/^[a-zA-Z0-9_.]+$/)
  @MaxLength(255)
  storeAppId!: string;

  @ApiProperty({ example: 'us', pattern: COUNTRY_PATTERN.source })
  @Matches(COUNTRY_PATTERN)
  country!: string;

  @ApiPropertyOptional({ enum: APP_STORE_LOCALIZATION_IDS })
  @IsOptional()
  @IsIn(APP_STORE_LOCALIZATION_IDS)
  localization?: AppStoreLocalization;
}

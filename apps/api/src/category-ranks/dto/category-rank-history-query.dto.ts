import { ApiPropertyOptional } from '@nestjs/swagger';
import { COUNTRY_PATTERN } from '@asobeast/shared';
import { IsISO8601, IsOptional, Matches } from 'class-validator';
import { NotBefore } from '../../common/validation/not-before.decorator';

export class CategoryRankHistoryQueryDto {
  @ApiPropertyOptional({
    description: 'The storefront to read. Defaults to the home storefront.',
    example: 'jp',
    pattern: COUNTRY_PATTERN.source,
  })
  @IsOptional()
  @Matches(COUNTRY_PATTERN)
  country?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  @NotBefore('from')
  to?: string;
}

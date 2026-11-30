import {
  COUNTRY_PATTERN,
  isUtcCalendarDate,
  RATING_GROWTH_EVENT_TYPES,
  RATING_GROWTH_WINDOWS,
  RATING_GROWTH_LAGS,
  type RatingGrowthEventInput,
  type RatingGrowthEventType,
  type RatingGrowthQuery,
  type RatingGrowthWindow,
  type RatingGrowthLag,
} from '@asobeast/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Validate,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';

@ValidatorConstraint({ name: 'ratingGrowthDate' })
class GrowthDateConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return (
      typeof value === 'string' &&
      isUtcCalendarDate(value) &&
      value >= '2008-07-10'
    );
  }

  defaultMessage(): string {
    return 'Use a valid UTC calendar date in YYYY-MM-DD form';
  }
}

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class GrowthMarketDto {
  @ApiProperty({ example: 'cn' })
  @Matches(COUNTRY_PATTERN)
  country!: string;
}

export class GrowthReportDto
  extends GrowthMarketDto
  implements RatingGrowthQuery
{
  @ApiProperty({ example: '2026-10-01' })
  @Validate(GrowthDateConstraint)
  from!: string;

  @ApiProperty({ example: '2026-10-30' })
  @Validate(GrowthDateConstraint)
  to!: string;

  @ApiPropertyOptional({ enum: RATING_GROWTH_WINDOWS })
  @IsOptional()
  @Type(() => Number)
  @IsIn(RATING_GROWTH_WINDOWS)
  window?: RatingGrowthWindow;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  align?: boolean;

  @ApiPropertyOptional({
    type: String,
    description: 'Up to five comma separated competitor IDs',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.split(',').filter(Boolean) : value,
  )
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  competitorIds?: string[];
}

export class GrowthCompetitorStateDto {
  @ApiProperty({ type: Boolean })
  @IsBoolean()
  active!: boolean;
}

export class GrowthEventDto implements RatingGrowthEventInput {
  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  title!: string;

  @ApiProperty({ enum: RATING_GROWTH_EVENT_TYPES })
  @IsIn(RATING_GROWTH_EVENT_TYPES)
  type!: RatingGrowthEventType;

  @ApiProperty({ example: '2026-10-01' })
  @Validate(GrowthDateConstraint)
  start!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Validate(GrowthDateConstraint)
  end?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Matches(COUNTRY_PATTERN)
  country?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 80 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  version?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 2000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

export class GrowthCorrelationDto extends GrowthReportDto {
  @ApiProperty({ example: 'keyword-1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  keywordId!: string;

  @ApiProperty({ enum: RATING_GROWTH_LAGS })
  @Type(() => Number)
  @IsIn(RATING_GROWTH_LAGS)
  lag!: RatingGrowthLag;
}

import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const MAX_DISCOVERY_DAYS = 90;

export class DiscoveryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(7)
  @Max(MAX_DISCOVERY_DAYS)
  days = 30;
}

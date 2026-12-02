import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CompetitorAddRequest } from '@asobeast/shared';
import { IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator';

export class AddCompetitorDto implements CompetitorAddRequest {
  @ApiProperty({
    example: 'https://apps.apple.com/us/app/rival-app/id1234567890',
  })
  @IsString()
  @IsNotEmpty()
  url!: string;

  @ApiPropertyOptional({ example: 'kr' })
  @IsOptional()
  @Matches(/^[a-z]{2}$/)
  country?: string;
}

export class CompetitorMarketDto {
  @ApiProperty({ example: 'kr' })
  @Matches(/^[a-z]{2}$/)
  country!: string;
}

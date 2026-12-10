import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { MetadataAuditResult } from '@asobeast/shared';
import { ListingQueryDto } from '../apps/dto/listing-query.dto';
import { MetadataService } from './metadata.service';

@ApiTags('metadata')
@Controller('apps/:id/metadata')
export class MetadataController {
  constructor(private readonly metadata: MetadataService) {}

  @Get('audit')
  @ApiOperation({
    summary: 'Metadata lint and keyword coverage matrix',
    description:
      'listingCapturedAt is the capture time of the public store listing used for the selected storefront and localization. It is null when no listing has been captured.',
  })
  audit(
    @Param('id') id: string,
    @Query() query: ListingQueryDto,
  ): Promise<MetadataAuditResult> {
    return this.metadata.audit(id, query.country, query.localization ?? null);
  }
}

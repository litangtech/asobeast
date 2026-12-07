import { Controller, Get, Query, UseInterceptors } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProductListing } from '@asobeast/shared';
import { SpendsStoreCapacity } from '../auth/decorators/spends-store-capacity.decorator';
import { OnDemandLimiter } from '../auth/on-demand.limiter';
import { StoreDeadlineInterceptor } from '../store-providers/store-deadline.interceptor';
import { ProductListingQueryDto } from './dto/product-listing-query.dto';
import { ProductListingService } from './product-listing.service';

@ApiTags('apps')
@Controller('store')
export class ProductListingController {
  constructor(
    private readonly listings: ProductListingService,
    private readonly limiter: OnDemandLimiter,
  ) {}

  @Get('product-listing')
  @SpendsStoreCapacity()
  @UseInterceptors(StoreDeadlineInterceptor)
  @ApiOperation({
    summary: 'Read public product metadata in a storefront',
    description:
      'Returns the latest matching workspace snapshot or reads the selected storefront on demand. A live read spends one store lookup. This route does not start tracking the product.',
  })
  read(@Query() query: ProductListingQueryDto): Promise<ProductListing> {
    return this.listings.read(query, () => this.limiter.consume('storeLookup'));
  }
}

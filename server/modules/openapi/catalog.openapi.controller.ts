import { Controller, Get, Query } from '@nestjs/common';
import {
  type OpenApiProductsResponse,
  type OpenApiQuestionsResponse,
} from '@shared/api.interface';
import { OpenApiQuestionsQueryDto } from './openapi.dto';
import { OpenApiService } from './openapi.service';

@Controller('openapi')
export class OpenApiCatalogController {
  constructor(private readonly openApiService: OpenApiService) {}

  @Get('products')
  async getProducts(): Promise<OpenApiProductsResponse> {
    return this.openApiService.getProducts();
  }

  @Get('questions')
  async getQuestions(
    @Query() query: OpenApiQuestionsQueryDto,
  ): Promise<OpenApiQuestionsResponse> {
    return this.openApiService.getQuestions(
      query.category,
      query.start,
      query.end,
      query.platform,
      query.productId,
    );
  }
}

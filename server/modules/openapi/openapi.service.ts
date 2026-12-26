import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { isNull } from 'drizzle-orm';
import { geoProductProfiles, geoProducts } from '@server/database/schema';
import { DashboardService } from '@server/modules/dashboard/dashboard.service';
import { GeoReportService } from '@server/modules/geo-report/geo-report.service';
import {
  GEO_REPORT_CATEGORIES,
  type DashboardGroupSummaryResponse,
  type DashboardGroupTrendsResponse,
  type DashboardHomeResponse,
  type DashboardMetaResponse,
  type GeoProductItem,
  type OpenApiCatalogGroup,
  type OpenApiProductProfile,
  type OpenApiProductQuestions,
  type OpenApiProductsResponse,
  type OpenApiQuestionsResponse,
} from '@shared/api.interface';

@Injectable()
export class OpenApiService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly dashboardService: DashboardService,
    private readonly geoReportService: GeoReportService,
  ) {}

  async getProducts(): Promise<OpenApiProductsResponse> {
    const [meta, profileRows, productRows, reportProducts] = await Promise.all([
      this.dashboardService.getMeta([...GEO_REPORT_CATEGORIES]),
      this.db
        .select({
          category: geoProductProfiles.category,
          brandName: geoProductProfiles.brandName,
          commonName: geoProductProfiles.commonName,
          productCategory: geoProductProfiles.productCategory,
          indication: geoProductProfiles.indication,
          dosage: geoProductProfiles.dosage,
          manufacturer: geoProductProfiles.manufacturer,
          features: geoProductProfiles.features,
          sources: geoProductProfiles.sources,
        })
        .from(geoProductProfiles),
      this.db
        .select({
          productId: geoProducts.productId,
          activeName: geoProducts.activeName,
          description: geoProducts.description,
        })
        .from(geoProducts)
        .where(isNull(geoProducts.delFlg)),
      this.geoReportService.getProducts(),
    ]);

    const profileMap = new Map<string, OpenApiProductProfile>();
    for (const row of profileRows) {
      profileMap.set(row.category, {
        brandName: row.brandName,
        commonName: row.commonName ?? null,
        productCategory: row.productCategory ?? null,
        indication: row.indication ?? null,
        dosage: row.dosage ?? null,
        manufacturer: row.manufacturer ?? null,
        features: row.features ?? null,
        sources: row.sources ?? null,
      });
    }
    const infoMap = new Map<
      string,
      { activeName: string | null; description: string | null }
    >();
    for (const row of productRows) {
      if (!row.productId) continue;
      infoMap.set(row.productId, {
        activeName: row.activeName ?? null,
        description: row.description ?? null,
      });
    }
    const windowMap = new Map<string, GeoProductItem>();
    for (const item of reportProducts) windowMap.set(item.name, item);

    const groups: OpenApiCatalogGroup[] = meta.groups.map((group) => ({
      category: group.category,
      profile: profileMap.get(group.category) ?? null,
      products: group.products.map((product) => {
        const info = infoMap.get(product.productId);
        const windowInfo = windowMap.get(product.productName);
        return {
          productId: product.productId,
          productName: product.productName,
          activeName: info?.activeName ?? null,
          description: info?.description ?? null,
          dataStart: windowInfo?.dataStart ?? null,
          dataEnd: windowInfo?.dataEnd ?? null,
        };
      }),
    }));

    return { window: meta.window, platforms: meta.platforms, groups };
  }

  async getQuestions(
    category: string,
    start?: string,
    end?: string,
    platform?: string,
    productId?: string,
  ): Promise<OpenApiQuestionsResponse> {
    if (!(GEO_REPORT_CATEGORIES as readonly string[]).includes(category)) {
      throw new BadRequestException(`未知的业务组：${category}`);
    }
    const summary: DashboardGroupSummaryResponse =
      await this.dashboardService.getGroupSummary(
        category,
        start,
        end,
        platform,
        productId,
      );
    const products: OpenApiProductQuestions[] = summary.products
      .filter((product) => !productId || product.productId === productId)
      .map((product) => {
        const coverage = summary.coverage[product.productId];
        const coveredCount = coverage?.coveredCount ?? 0;
        const totalCount = coverage?.totalCount ?? 0;
        return {
          productId: product.productId,
          productName: product.productName,
          coveredCount,
          totalCount,
          coverageRate: totalCount > 0 ? coveredCount / totalCount : null,
          items: coverage?.items ?? [],
        };
      });
    return { category, window: summary.window, products };
  }

  getDashboardMeta(): Promise<DashboardMetaResponse> {
    return this.dashboardService.getMeta([...GEO_REPORT_CATEGORIES]);
  }

  getDashboardHome(
    start?: string,
    end?: string,
    platform?: string,
  ): Promise<DashboardHomeResponse> {
    return this.dashboardService.getHome(start, end, platform);
  }

  getDashboardGroupSummary(
    category: string,
    start?: string,
    end?: string,
    platform?: string,
    productId?: string,
  ): Promise<DashboardGroupSummaryResponse> {
    return this.dashboardService.getGroupSummary(
      category,
      start,
      end,
      platform,
      productId,
    );
  }

  getDashboardGroupTrends(
    category: string,
    start?: string,
    end?: string,
    platform?: string,
  ): Promise<DashboardGroupTrendsResponse> {
    return this.dashboardService.getGroupTrends(
      category,
      start,
      end,
      platform,
    );
  }
}

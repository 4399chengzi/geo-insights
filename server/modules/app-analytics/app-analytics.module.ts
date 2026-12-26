import { Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { AppAnalyticsController } from './app-analytics.controller';
import { ApiMetricsMiddleware } from './app-analytics.middleware';
import { AppAnalyticsService } from './app-analytics.service';

@Module({
  controllers: [AppAnalyticsController],
  providers: [AppAnalyticsService],
  exports: [AppAnalyticsService],
})
export class AppAnalyticsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(ApiMetricsMiddleware).forRoutes('*');
  }
}

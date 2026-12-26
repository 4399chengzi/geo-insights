import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { TRACK_PATH } from './app-analytics.constants';
import { AppAnalyticsService } from './app-analytics.service';

/** 统计 /api 与 /openapi 的请求量、5xx 错误数与耗时；仅登录用户的请求计入 */
@Injectable()
export class ApiMetricsMiddleware implements NestMiddleware {
  constructor(private readonly appAnalyticsService: AppAnalyticsService) {}

  use(req: Request, res: Response, next: NextFunction): void {
    // 网关转发后原始 URL 可能带 /app/<appId> 前缀，这里按包含匹配
    const path = (req.originalUrl ?? req.url ?? '').split('?')[0];
    const tracked = path.includes('/api/') || path.includes('/openapi/');
    if (!tracked || path.endsWith(TRACK_PATH)) {
      next();
      return;
    }
    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      if (!req.userContext?.userId) return;
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      this.appAnalyticsService.recordRequest(res.statusCode, durationMs);
    });
    next();
  }
}

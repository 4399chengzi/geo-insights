import { Body, Controller, Post, Req } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import type {
  AppAnalyticsTrackResponse,
} from '@shared/api.interface';
import { TrackPageVisitDto } from './app-analytics.dto';
import { AppAnalyticsService } from './app-analytics.service';
import { deviceTypeOf, normalizePagePath } from './app-analytics.utils';

@Controller('api/app-analytics')
@NeedLogin()
export class AppAnalyticsController {
  constructor(private readonly appAnalyticsService: AppAnalyticsService) {}

  @Post('track')
  async track(
    @Req() req: Request,
    @Body() dto: TrackPageVisitDto,
  ): Promise<AppAnalyticsTrackResponse> {
    const page = normalizePagePath(dto.page);
    const userId = req.userContext?.userId ?? '';
    if (!page || !userId) return { ok: false };
    await this.appAnalyticsService.recordVisit({
      userId,
      page,
      deviceType: deviceTypeOf(
        String(req.headers['user-agent'] ?? ''),
        String(req.headers['sec-ch-ua-mobile'] ?? ''),
      ),
      env: req.userContext?.env === 'preview' ? 'preview' : 'runtime',
    });
    return { ok: true };
  }
}

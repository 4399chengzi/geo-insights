import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { AnalyzeService } from '@server/modules/analyze/analyze.service';
import { FactsService } from '@server/modules/analyze/facts.service';
import type {
  GeoBatchReanalyzeItem,
  GeoBatchReanalyzeResponse,
} from '@shared/api.interface';
import { BatchReanalyzeDto } from './batch-reanalyze.dto';

const FULL_RANGE = { start: '1970-01-01', end: '2999-12-31' };
const WAIT_INTERVAL_MS = 4000;
const WAIT_TIMEOUT_MS = 20 * 60 * 1000;
const DEFAULT_RANGE_DAYS = 30;

function shanghaiToday(): string {
  const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

function shiftIsoDate(date: string, days: number): string {
  const base = new Date(`${date}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

/** 默认窗口：近 30 天（含今天，Asia/Shanghai） */
function near30DaysRange(): { start: string; end: string } {
  const end = shanghaiToday();
  return { start: shiftIsoDate(end, -(DEFAULT_RANGE_DAYS - 1)), end };
}

interface BatchTarget {
  category: string;
  window: { start: string; end: string };
}

@Injectable()
export class BatchReanalyzeService {
  private readonly logger = new Logger(BatchReanalyzeService.name);

  constructor(
    private readonly analyzeService: AnalyzeService,
    private readonly factsService: FactsService,
  ) {}

  async start(dto: BatchReanalyzeDto): Promise<GeoBatchReanalyzeResponse> {
    if (Boolean(dto.startDate) !== Boolean(dto.endDate)) {
      throw new BadRequestException('请同时填写分析开始日期与结束日期');
    }
    if (dto.startDate && dto.endDate && dto.startDate > dto.endDate) {
      throw new BadRequestException('分析开始日期不能晚于结束日期');
    }
    const categories = [...new Set(dto.categories)];
    const requested =
      dto.startDate && dto.endDate
        ? { start: dto.startDate, end: dto.endDate }
        : FULL_RANGE;

    const items: GeoBatchReanalyzeItem[] = await Promise.all(
      categories.map(async (category: string) => {
        const window =
          dto.startDate && dto.endDate
            ? await this.factsService.resolveActualWindow(category, requested)
            : await this.resolveDefaultWindow(category);
        return {
          category,
          window,
          skipped: !window,
          reason: window ? null : '监测数据范围内没有该组数据',
        };
      }),
    );

    const targets: BatchTarget[] = [];
    items.forEach((item: GeoBatchReanalyzeItem) => {
      if (item.window) {
        targets.push({ category: item.category, window: item.window });
      }
    });
    if (!targets.length) {
      return { items, message: '所选产品组在监测数据范围内均无数据，未启动分析' };
    }

    void this.runSequentially(targets).catch((error: unknown) => {
      this.logger.error(
        'batch reanalyze queue crashed',
        error instanceof Error ? error.stack : String(error),
      );
    });
    return {
      items,
      message: `已提交 ${targets.length} 个产品组，按顺序逐个重新分析`,
    };
  }

  private async resolveDefaultWindow(
    category: string,
  ): Promise<{ start: string; end: string } | null> {
    const near = await this.factsService.resolveActualWindow(
      category,
      near30DaysRange(),
    );
    if (near) return near;
    return this.factsService.resolveActualWindow(category, FULL_RANGE);
  }

  private async runSequentially(targets: BatchTarget[]): Promise<void> {
    for (const target of targets) {
      const month = target.window.end.slice(0, 7);
      try {
        const started = await this.analyzeService.startTask(
          target.category,
          month,
          true,
          undefined,
          target.window,
        );
        const actual = started.window ?? target.window;
        const status = await this.waitUntilIdle(target.category, actual);
        this.logger.log(
          `batch reanalyze done ${target.category} ${actual.start}~${actual.end} status=${status} `,
        );
      } catch (error) {
        this.logger.error(
          `batch reanalyze failed ${target.category} ${month}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
  }

  private async waitUntilIdle(
    category: string,
    window: { start: string; end: string },
  ): Promise<string> {
    const deadline = Date.now() + WAIT_TIMEOUT_MS;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, WAIT_INTERVAL_MS));
      const status = await this.analyzeService.getStatus(
        category,
        undefined,
        window,
      );
      if (status.taskStatus !== 'running') {
        return status.taskStatus;
      }
    }
    throw new Error(`${category} 分析等待超时`);
  }
}

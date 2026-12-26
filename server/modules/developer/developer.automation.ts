import { Logger } from '@nestjs/common';
import { Automation, BindTrigger } from '@lark-apaas/nestjs-trigger';
import { GEO_REPORT_CATEGORIES } from '@shared/api.interface';
import { BatchReanalyzeDto } from './batch-reanalyze.dto';
import { BatchReanalyzeService } from './batch-reanalyze.service';
import { DeveloperService, type MigrationStage } from './developer.service';

@Automation()
export class DeveloperAutomationService {
  private readonly logger = new Logger(DeveloperAutomationService.name);

  constructor(
    private readonly developerService: DeveloperService,
    private readonly batchReanalyzeService: BatchReanalyzeService,
  ) {}

  @BindTrigger('geo_daily_migration', {
    actionName: 'GeoDailyMigration',
    actionDesc:
      '每晚 24:00（次日 00:00）增量迁移源库全部数据（全量保留历史，不清理旧数据），迁移全部完成后自动重新分析全部产品组报告',
  })
  async runDailyMigration() {
    const result = await this.runStage('全部阶段', 'all');
    if (result.completed) {
      await this.triggerNightlyReanalyze();
    } else {
      this.logger.log(`迁移尚未全部完成（${result.message}），完成后由续跑任务触发重新分析`);
    }
    return result;
  }

  @BindTrigger('geo_daily_migration_runs', {
    actionName: 'GeoDailyMigrationRuns',
    actionDesc:
      '每晚 00:30 补跑运行明细表（承住 24:00 任务因单次时间上限未跑完的部分，全量保留历史）',
  })
  async runDailyMigrationRuns() {
    return this.runStage('运行明细', 'runs');
  }

  @BindTrigger('geo_daily_migration_answers', {
    actionName: 'GeoDailyMigrationAnswers',
    actionDesc:
      '每晚 01:00 补跑引用明细与回答正文；若仍有补齐的数据，再触发一次全部产品组重新分析',
  })
  async runDailyMigrationAnswers() {
    const result = await this.runStage('引用明细与回答正文', 'answers');
    if (result.insertedRows > 0) await this.runNightlyReanalyze();
    return result;
  }

  @BindTrigger('geo_migration_resume', {
    actionName: 'GeoMigrationResume',
    actionDesc:
      '每 30 分钟检查是否有未完成的增量迁移，有则从上次保存的断点继续迁移，直到全部完成',
  })
  async runMigrationResume() {
    const result = await this.developerService.resumeUnfinishedMigration();
    if (!result) {
      this.logger.log('迁移续跑检查：没有未完成的迁移');
      return { ok: true, completed: true, message: '没有未完成的迁移' };
    }
    this.logger.log(
      `迁移续跑：${result.completed ? '已完成' : '仍在进行'}，本次补齐 ${result.insertedRows} 行，耗时 ${result.durationMs}ms`,
    );
    if (result.completed && result.trigger === 'cron') {
      await this.triggerNightlyReanalyze();
    }
    return result;
  }

  /** 夜间批量重新分析每日只提交一次：平台重复投递同一触发器时跳过，避免同一批报告重复调 AI */
  private async triggerNightlyReanalyze(): Promise<void> {
    const day = shanghaiToday();
    const claimed = await this.developerService.claimNightlyReanalyze(day);
    if (!claimed) {
      this.logger.log(`今晚（${day}）已提交过重新分析，跳过重复触发`);
      return;
    }
    await this.runNightlyReanalyze();
  }

  private async runStage(label: string, stage: MigrationStage) {
    this.logger.log(`定时增量迁移任务开始：${label}`);
    const result = await this.developerService.runIncrementalMigration('cron', stage);
    if (!result.ok) {
      this.logger.warn(`定时增量迁移未成功（${label}）：${result.message}`);
    } else if (result.completed) {
      this.logger.log(
        `定时增量迁移完成（${label}）：补齐 ${result.insertedRows} 行，耗时 ${result.durationMs}ms`,
      );
    } else {
      this.logger.log(
        `定时增量迁移本段结束（${label}）：补齐 ${result.insertedRows} 行，进度已保存，将由续跑任务继续`,
      );
    }
    return result;
  }

  private async runNightlyReanalyze(): Promise<void> {
    const dto: BatchReanalyzeDto = { categories: [...GEO_REPORT_CATEGORIES] };
    try {
      const started = await this.batchReanalyzeService.start(dto);
      this.logger.log(`定时重新分析已提交：${started.message}`);
    } catch (error) {
      await this.developerService.releaseNightlyReanalyze().catch(() => undefined);
      this.logger.error(
        '定时重新分析提交失败',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}

function shanghaiToday(): string {
  return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

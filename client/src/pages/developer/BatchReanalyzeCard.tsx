import { useMemo, useState } from 'react';
import { Button } from '@client/src/components/ui/button';
import { Badge } from '@client/src/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@client/src/components/ui/card';
import { Checkbox } from '@client/src/components/ui/checkbox';
import { Input } from '@client/src/components/ui/input';
import { Label } from '@client/src/components/ui/label';
import { GEO_REPORT_CATEGORIES } from '@shared/api.interface';
import {
  useBatchReanalyze,
  type BatchRow,
  type BatchRowStage,
} from './useBatchReanalyze';
import { getDefaultBatchRange } from './batch-api';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;

const STAGE_LABELS: Record<BatchRowStage, string> = {
  skipped: '无数据',
  queued: '排队中',
  running: '分析中',
  done: '已完成',
  failed: '失败',
};

const stageClassName = (stage: BatchRowStage): string => {
  switch (stage) {
    case 'running':
      return 'border-transparent bg-primary text-primary-foreground';
    case 'done':
      return 'border-md-success/40 text-md-success';
    case 'failed':
      return 'border-transparent bg-destructive text-destructive-foreground';
    default:
      return 'text-muted-foreground';
  }
};

const BatchReanalyzeCard = () => {
  const [selected, setSelected] = useState<string[]>([]);
  const [startDate, setStartDate] = useState<string>(() => getDefaultBatchRange().start);
  const [endDate, setEndDate] = useState<string>(() => getDefaultBatchRange().end);
  const { rows, isRunning, submitting, message, error, submit } =
    useBatchReanalyze();

  const rangeError = useMemo(() => {
    if (!startDate && !endDate) return '';
    if (!startDate || !endDate) return '开始日期与结束日期需同时填写';
    if (!DATE_PATTERN.test(startDate) || !DATE_PATTERN.test(endDate)) {
      return '日期格式应为 YYYY-MM-DD';
    }
    if (startDate > endDate) return '开始日期不能晚于结束日期';
    return '';
  }, [startDate, endDate]);

  const allSelected = selected.length === GEO_REPORT_CATEGORIES.length;
  const doneCount = rows.filter((row: BatchRow) => row.stage === 'done').length;
  const failedCount = rows.filter(
    (row: BatchRow) => row.stage === 'failed',
  ).length;
  const skippedCount = rows.filter(
    (row: BatchRow) => row.stage === 'skipped',
  ).length;
  const finished = rows.length > 0 && !isRunning;

  const toggleCategory = (category: string, checked: boolean): void => {
    setSelected((prev: string[]) =>
      checked ? [...prev, category] : prev.filter((item: string) => item !== category),
    );
  };

  const handleStart = (): void => {
    if (!selected.length || rangeError) return;
    void submit(selected, startDate, endDate);
  };

  return (
    <Card className="m3-card">
      <CardHeader className="border-b border-md-outline-variant">
        <CardTitle className="md-title-medium">批量重新分析</CardTitle>
        <CardDescription className="md-body-small">
          勾选多个产品组后一键提交，服务端按顺序逐个重新分析；提交后任务继续执行，可离开页面。
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="md-label-large">选择产品组</Label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isRunning || submitting}
              onClick={() => setSelected(allSelected ? [] : [...GEO_REPORT_CATEGORIES])}
            >
              {allSelected ? '清空' : '全选'}
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {GEO_REPORT_CATEGORIES.map((category: string, index: number) => {
              const id = `batch-reanalyze-${index}`;
              return (
                <Label
                  key={category}
                  htmlFor={id}
                  className="m3-panel dev-hover-row flex cursor-pointer items-center gap-2 px-3 py-2 md-body-medium"
                >
                  <Checkbox
                    id={id}
                    checked={selected.includes(category)}
                    disabled={isRunning || submitting}
                    onCheckedChange={(checked: boolean | 'indeterminate') =>
                      toggleCategory(category, checked === true)
                    }
                  />
                  {category}
                </Label>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="batch-reanalyze-start">开始日期</Label>
              <Input
                id="batch-reanalyze-start"
                placeholder="默认近 30 天"
                value={startDate}
                disabled={isRunning || submitting}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                  setStartDate(event.target.value.trim())
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="batch-reanalyze-end">结束日期</Label>
              <Input
                id="batch-reanalyze-end"
                placeholder="默认近 30 天"
                value={endDate}
                disabled={isRunning || submitting}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                  setEndDate(event.target.value.trim())
                }
              />
            </div>
          </div>
          <p className="md-body-small text-md-on-surface-variant">
            默认近 30 天（含今天），可自行调整；日期格式 YYYY-MM-DD，留空时同样按近 30 天处理，超出监测数据范围的日期会自动截断。
          </p>
          {rangeError ? (
            <p className="md-body-small text-md-error">{rangeError}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={handleStart}
            disabled={
              !selected.length || Boolean(rangeError) || isRunning || submitting
            }
          >
            {submitting ? '提交中…' : isRunning ? '分析进行中…' : '一键重新分析'}
          </Button>
          <span className="md-body-small tabular-nums text-md-on-surface-variant">
            已选 {selected.length} / {GEO_REPORT_CATEGORIES.length} 个产品组
          </span>
        </div>

        {message ? (
          <p className="md-body-medium text-md-on-surface-variant">{message}</p>
        ) : null}
        {error ? <p className="md-body-medium text-md-error">{error}</p> : null}

        {rows.length ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="md-title-small">分析进度</p>
              <p className="md-body-small tabular-nums text-md-on-surface-variant">
                已完成 {doneCount} · 失败 {failedCount} · 无数据 {skippedCount} · 共{' '}
                {rows.length}
              </p>
            </div>
            <div className="space-y-2">
              {rows.map((row: BatchRow) => (
                <div
                  key={row.item.category}
                  className="m3-panel space-y-1 px-4 py-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="md-label-large">{row.item.category}</span>
                      <span className="md-body-small tabular-nums text-md-on-surface-variant">
                        {row.item.window
                          ? `${row.item.window.start} ~ ${row.item.window.end}`
                          : row.item.reason ?? '无数据'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {row.status?.reportVersion ? (
                        <span className="md-body-small tabular-nums text-md-on-surface-variant">
                          v{row.status.reportVersion}
                        </span>
                      ) : null}
                      <Badge
                        variant="outline"
                        className={stageClassName(row.stage)}
                      >
                        {STAGE_LABELS[row.stage]}
                      </Badge>
                    </div>
                  </div>
                  {row.stage === 'failed' && row.status?.error ? (
                    <p className="md-body-small text-md-error">{row.status.error}</p>
                  ) : null}
                </div>
              ))}
            </div>
            {finished ? (
              <p
                className={
                  failedCount
                    ? 'md-body-small text-md-error'
                    : 'md-body-small text-md-success'
                }
              >
                {failedCount
                  ? `有 ${failedCount} 个产品组分析失败，可到报告页单独重试或再次提交`
                  : '全部产品组重新分析完成'}
              </p>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default BatchReanalyzeCard;

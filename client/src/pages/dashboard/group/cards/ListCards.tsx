import { useMemo, useState } from 'react';
import { Table } from '@lark-apaas/client-toolkit/antd-table';
import type { TableColumnsType } from '@lark-apaas/client-toolkit/antd-table';
import { Badge } from '@client/src/components/ui/badge';
import { Input } from '@client/src/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@client/src/components/ui/popover';
import { MetricCard } from '@client/src/pages/dashboard/components/MetricCard';
import { M3_TOKENS, platformLabel } from '@client/src/pages/dashboard/dashboard-colors';
import type {
  DashboardCollectionResponse,
  DashboardCollectionRow,
  DashboardGapRow,
  DashboardGroupSummaryResponse,
  DashboardOpportunityRow,
} from '@shared/api.interface';

const formatRate = (numerator: number, denominator: number): string =>
  denominator > 0 ? `${((numerator / denominator) * 100).toFixed(2)}%` : '暂无样本';

const rateOf = (numerator: number, denominator: number): number | null =>
  denominator > 0 ? (numerator / denominator) * 100 : null;

const PromptCell = ({ text }: { text: string }) => {
  if (text.length <= 60) {
    return <span className="break-words md-body-medium text-md-on-surface-variant">{text}</span>;
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="break-words text-left md-body-medium text-md-on-surface-variant hover:text-md-on-surface"
        >
          {`${text.slice(0, 60)}…`}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        collisionPadding={12}
        className="max-w-[calc(100vw-2rem)] md-body-small text-md-on-surface-variant sm:max-w-96"
      >
        {text}
      </PopoverContent>
    </Popover>
  );
};

interface CompetitorGapCardProps {
  summary: DashboardGroupSummaryResponse;
  className?: string;
}

export const CompetitorGapCard = ({ summary, className }: CompetitorGapCardProps) => {
  const rows = useMemo(
    () =>
      [...summary.gap].sort(
        (a, b) =>
          rateOf(b.competitorMentionCount, b.competitorValidCount) ?? 0 -
          (rateOf(a.competitorMentionCount, a.competitorValidCount) ?? 0),
      ),
    [summary.gap],
  );
  const ownRate = rows.length > 0 ? rateOf(rows[0].ownMentionCount, rows[0].ownValidCount) : null;

  const columns: TableColumnsType<DashboardGapRow> = [
    {
      title: '竞品名',
      dataIndex: 'competitorName',
      key: 'competitorName',
      render: (_value: string, record: DashboardGapRow) => (
        <span className="break-words md-body-medium text-md-on-surface">
          {record.competitorName}
        </span>
      ),
    },
    {
      title: '竞品提及率',
      dataIndex: 'competitorMentionCount',
      key: 'competitorMentionCount',
      width: 120,
      align: 'right',
      render: (_value: number, record: DashboardGapRow) => (
        <span className="md-body-medium tabular-nums text-md-on-surface">
          {formatRate(record.competitorMentionCount, record.competitorValidCount)}
        </span>
      ),
    },
    {
      title: '本品提及率',
      dataIndex: 'ownMentionCount',
      key: 'ownMentionCount',
      width: 120,
      align: 'right',
      render: (_value: number, record: DashboardGapRow) => (
        <span className="md-body-medium tabular-nums text-md-on-surface">
          {formatRate(record.ownMentionCount, record.ownValidCount)}
        </span>
      ),
    },
    {
      title: '差值',
      key: 'diff',
      width: 110,
      align: 'right',
      render: (_value: unknown, record: DashboardGapRow) => {
        const own = rateOf(record.ownMentionCount, record.ownValidCount);
        const competitor = rateOf(record.competitorMentionCount, record.competitorValidCount);
        if (own === null || competitor === null) {
          return <span className="md-body-medium text-md-on-surface-variant">暂无样本</span>;
        }
        const diff = own - competitor;
        const color =
          diff > 0
            ? M3_TOKENS.success
            : diff < 0
              ? M3_TOKENS.error
              : M3_TOKENS.onSurfaceVariant;
        const text = `${diff > 0 ? '+' : ''}${diff.toFixed(2)}%`;
        return (
          <span className="md-body-medium font-medium tabular-nums" style={{ color }}>
            {text}
          </span>
        );
      },
    },
    {
      title: '样本数',
      dataIndex: 'ownValidCount',
      key: 'ownValidCount',
      width: 100,
      align: 'right',
      render: (_value: number, record: DashboardGapRow) => (
        <span className="md-body-small tabular-nums text-md-on-surface-variant">
          {record.ownValidCount}
        </span>
      ),
    },
  ];

  return (
    <MetricCard
      no="11"
      title="竞品提及差"
      caliber="竞品提及差=本品提及率-竞品提及率；竞品率分母为本品同一批监测样本；正值为本品领先。数据为组级聚合。"
      className={className}
    >
      <div className="md-body-small mb-2 flex flex-wrap items-center gap-2 text-md-on-surface-variant">
        <span>
          本品窗口提及率 {ownRate === null ? '暂无样本' : `${ownRate.toFixed(2)}%`}
        </span>
        <span>·</span>
        <span>竞品 {rows.length} 个</span>
      </div>
      {rows.length > 0 ? (
        <Table<DashboardGapRow>
          columns={columns}
          dataSource={rows}
          rowKey="competitorId"
          size="small"
          scroll={{ x: 640, y: 320 }}
          pagination={{ pageSize: 20, showSizeChanger: false }}
        />
      ) : (
        <div className="md-body-medium flex h-[160px] items-center justify-center text-md-on-surface-variant">
          窗口内无竞品提及数据
        </div>
      )}
    </MetricCard>
  );
};

interface OpportunityCardProps {
  summary: DashboardGroupSummaryResponse;
  className?: string;
}

export const OpportunityCard = ({ summary, className }: OpportunityCardProps) => {
  const [keyword, setKeyword] = useState<string>('');

  const filteredRows = useMemo<DashboardOpportunityRow[]>(() => {
    const trimmed = keyword.trim();
    if (!trimmed) return summary.opportunity;
    return summary.opportunity.filter(
      (row) =>
        row.promptText.includes(trimmed) ||
        row.competitorNames.some((name) => name.includes(trimmed)),
    );
  }, [summary.opportunity, keyword]);

  const columns: TableColumnsType<DashboardOpportunityRow> = [
    {
      title: '问题原文',
      dataIndex: 'promptText',
      key: 'promptText',
      render: (_value: string, record: DashboardOpportunityRow) => (
        <PromptCell text={record.promptText} />
      ),
    },
    {
      title: '平台',
      dataIndex: 'platforms',
      key: 'platforms',
      width: 180,
      render: (_value: string[], record: DashboardOpportunityRow) =>
        record.platforms.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {record.platforms.map((platform) => (
              <Badge
                key={platform}
                className="bg-md-surface-container font-normal text-md-on-surface-variant"
              >
                {platformLabel(platform)}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="md-body-medium text-md-on-surface-variant">—</span>
        ),
    },
    {
      title: '样本',
      dataIndex: 'validAnswerCount',
      key: 'validAnswerCount',
      width: 80,
      align: 'right',
    },
    {
      title: '出现竞品',
      dataIndex: 'competitorNames',
      key: 'competitorNames',
      width: 200,
      render: (_value: string[], record: DashboardOpportunityRow) => (
        <span className="break-words md-body-medium text-md-on-surface-variant">
          {record.competitorNames.length > 0 ? record.competitorNames.join('、') : '—'}
        </span>
      ),
    },
    {
      title: '最近出现',
      dataIndex: 'lastDate',
      key: 'lastDate',
      width: 110,
    },
    {
      title: '状态',
      dataIndex: 'pending',
      key: 'pending',
      width: 100,
      render: (_value: boolean, record: DashboardOpportunityRow) =>
        record.pending ? (
          <Badge className="bg-md-surface-container text-md-on-surface-variant">待采集</Badge>
        ) : (
          <Badge className="bg-md-success-container text-md-on-success-container">有机会</Badge>
        ),
    },
  ];

  return (
    <MetricCard
      no="14"
      title="未覆盖机会清单"
      caliber="机会清单=有推荐机会但未进入推荐回答的问题；待采集=应采集但窗口内无有效回答。"
      className={className}
    >
      <div className="mb-2">
        <Input
          aria-label="搜索问题或竞品"
          placeholder="搜索问题或竞品"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          className="m3-field h-10 max-w-xs"
        />
      </div>
      {filteredRows.length > 0 ? (
        <Table<DashboardOpportunityRow>
          columns={columns}
          dataSource={filteredRows}
          rowKey="promptId"
          size="small"
          scroll={{ x: 640, y: 320 }}
          pagination={{ pageSize: 20, showSizeChanger: false }}
        />
      ) : (
        <div className="md-body-medium flex h-[160px] items-center justify-center text-md-on-surface-variant">
          窗口内暂无未覆盖机会
        </div>
      )}
    </MetricCard>
  );
};

interface CollectionSuccessCardProps {
  collection: DashboardCollectionResponse;
  className?: string;
}

export const CollectionSuccessCard = ({
  collection,
  className,
}: CollectionSuccessCardProps) => {
  const rows = useMemo(
    () =>
      [...collection.rows].sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return a.platform.localeCompare(b.platform);
      }),
    [collection.rows],
  );
  const totalPlanned = rows.reduce((sum, row) => sum + row.plannedCount, 0);
  const totalValid = rows.reduce((sum, row) => sum + row.validCount, 0);

  const columns: TableColumnsType<DashboardCollectionRow> = [
    {
      title: '日期',
      dataIndex: 'date',
      key: 'date',
      width: 120,
    },
    {
      title: '平台',
      dataIndex: 'platform',
      key: 'platform',
      width: 120,
      render: (_value: string, record: DashboardCollectionRow) =>
        platformLabel(record.platform),
    },
    {
      title: '应采集',
      dataIndex: 'plannedCount',
      key: 'plannedCount',
      width: 100,
      align: 'right',
    },
    {
      title: '有效',
      dataIndex: 'validCount',
      key: 'validCount',
      width: 100,
      align: 'right',
    },
    {
      title: '失败',
      key: 'failed',
      width: 100,
      align: 'right',
      render: (_value: unknown, record: DashboardCollectionRow) => {
        const failed = record.plannedCount - record.validCount;
        return (
          <span
            className="md-body-medium tabular-nums"
            style={{ color: failed > 0 ? M3_TOKENS.error : M3_TOKENS.onSurfaceVariant }}
          >
            {failed > 0 ? failed : 0}
          </span>
        );
      },
    },
    {
      title: '成功率',
      key: 'rate',
      width: 110,
      align: 'right',
      render: (_value: unknown, record: DashboardCollectionRow) => (
        <span className="md-body-medium tabular-nums text-md-on-surface">
          {formatRate(record.validCount, record.plannedCount)}
        </span>
      ),
    },
  ];

  return (
    <MetricCard
      no="15"
      title="采集成功率"
      caliber="采集成功率=有效回答数/应采集数；应采集数按关注点计划×平台×日计。"
      className={className}
    >
      <div className="flex items-baseline gap-2">
        <span className="md-headline-small tabular-nums text-md-on-surface">
          {formatRate(totalValid, totalPlanned)}
        </span>
        <span className="md-body-small text-md-on-surface-variant">
          有效 {totalValid} / 应采集 {totalPlanned}
        </span>
      </div>
      {rows.length > 0 ? (
        <div className="mt-3">
          <Table<DashboardCollectionRow>
            columns={columns}
            dataSource={rows}
            rowKey={(record: DashboardCollectionRow) => `${record.date}-${record.platform}`}
            size="small"
            scroll={{ x: 640, y: 320 }}
            pagination={{ pageSize: 20, showSizeChanger: false }}
          />
        </div>
      ) : (
        <div className="md-body-medium mt-3 flex h-[160px] items-center justify-center text-md-on-surface-variant">
          窗口内无采集计划
        </div>
      )}
    </MetricCard>
  );
};

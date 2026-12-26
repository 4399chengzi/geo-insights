import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

import { Markdown } from '@client/src/components/ui/markdown';
import { Skeleton } from '@client/src/components/ui/skeleton';
import { platformLabel } from '@client/src/pages/dashboard/dashboard-colors';
import { useGroupAnswer } from '@client/src/pages/dashboard/dashboard-api';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

const formatCitedAt = (value: string): string => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const readErrorMessage = (error: unknown): string => {
  const candidate = error as {
    message?: string;
    response?: { data?: { error?: { message?: string } } };
  };
  return (
    candidate?.response?.data?.error?.message ??
    candidate?.message ??
    '回答加载失败，请稍后重试'
  );
};

const AnswerSkeleton = () => (
  <div className="shimmer-sweep space-y-4">
    <div className="m3-card space-y-4 p-4 sm:p-6">
      <div className="flex items-center gap-2">
        <Skeleton className="h-5 w-16 rounded-full" />
        <Skeleton className="h-4 w-40 rounded-[4px]" />
      </div>
      <Skeleton className="h-6 w-3/4 rounded-[4px]" />
      <div className="space-y-2 pt-2">
        <Skeleton className="h-4 w-full rounded-[4px]" />
        <Skeleton className="h-4 w-full rounded-[4px]" />
        <Skeleton className="h-4 w-11/12 rounded-[4px]" />
        <Skeleton className="h-4 w-4/5 rounded-[4px]" />
        <Skeleton className="h-4 w-full rounded-[4px]" />
        <Skeleton className="h-4 w-2/3 rounded-[4px]" />
      </div>
    </div>
  </div>
);

const DashboardAnswerPage = () => {
  const { attemptId = '' } = useParams<{ attemptId: string }>();
  const [searchParams] = useSearchParams();
  const category = searchParams.get('category') ?? '';
  const query = useGroupAnswer(category, attemptId);
  const detail = query.data;
  const backTo = `/dashboard?group=${encodeURIComponent(category)}`;

  return (
    <div className="m3-page min-h-screen px-4 py-6">
      <div className="mx-auto max-w-[980px]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Link
            to={backTo}
            aria-label="返回看板"
            className="m3-chip md-label-large inline-flex h-10 items-center gap-1.5 px-4"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            返回看板
          </Link>
          <span className="md-body-small text-md-on-surface-variant">原始回答</span>
        </div>

        {!category || !attemptId ? (
          <div className="m3-card p-6 text-center md-body-large text-md-on-surface-variant">
            缺少回答定位信息，请从看板重新进入。
          </div>
        ) : query.isLoading ? (
          <AnswerSkeleton />
        ) : query.isError || !detail ? (
          <div className="m3-card p-6 text-center">
            <p className="md-body-large text-md-on-surface-variant">
              {readErrorMessage(query.error)}
            </p>
            <Link
              to={backTo}
              className="md-label-large mt-4 inline-flex h-10 items-center rounded-full bg-md-primary px-5 text-md-on-primary"
            >
              返回看板
            </Link>
          </div>
        ) : (
          <div className="blur-in space-y-4">
            <article className="m3-card p-4 sm:p-6">
              <div className="flex flex-wrap items-center gap-2 md-body-small text-md-on-surface-variant">
                <span className="md-label-medium rounded-full bg-md-primary-container px-2.5 py-1 text-md-on-primary-container">
                  {platformLabel(detail.platform)}
                </span>
                {detail.productName && <span>{detail.productName}</span>}
                {formatCitedAt(detail.citedAt) && (
                  <span>采集于 {formatCitedAt(detail.citedAt)}</span>
                )}
              </div>
              <h1 className="md-headline-small mt-3 text-md-on-surface">
                {detail.question || '相关提问'}
              </h1>
              <div className="mt-4 border-t border-md-outline-variant pt-4">
                <Markdown className="prose prose-sm max-w-none prose-headings:text-md-on-surface prose-p:text-md-on-surface prose-p:leading-relaxed prose-li:text-md-on-surface-variant prose-strong:text-md-on-surface prose-table:text-xs prose-td:text-md-on-surface-variant prose-th:text-md-on-surface">
                  {detail.answer}
                </Markdown>
              </div>
            </article>

            {detail.citations.length > 0 && (
              <section className="m3-card p-4 sm:p-6">
                <h2 className="md-title-medium text-md-on-surface">回答引用来源</h2>
                <ul className="mt-3 space-y-2">
                  {detail.citations.map((citation) => (
                    <li
                      key={`${citation.url}-${citation.title}`}
                      className="m3-panel px-3 py-2 md-body-medium"
                    >
                      <UniversalLink
                        to={citation.url}
                        target="_blank"
                        rel="noreferrer"
                        className="block text-md-on-surface hover:text-md-primary"
                      >
                        <span className="font-medium">{citation.name}</span>
                        {citation.title && (
                          <span className="ml-2 text-md-on-surface-variant">
                            {citation.title}
                          </span>
                        )}
                      </UniversalLink>
                      <span className="md-body-small mt-0.5 block break-all text-md-on-surface-variant">
                        {citation.url}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default DashboardAnswerPage;

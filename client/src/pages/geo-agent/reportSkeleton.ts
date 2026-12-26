/**
 * 报告页加载态骨架（扫光骨架屏）。
 * 只负责「按报告版式摆好灰色占位块」，光带动画由 index.css 的 .shimmer-sweep 提供。
 * 骨架根节点保留 #analysisTitle / #analysisSubtitle / #analysisStatus，
 * runtime.ts 的 renderAnalysisPhase / resetTrace 会往这三个节点写阶段文字。
 */
export interface ReportSkeletonOptions {
  title?: string;
  subtitle?: string;
  status?: string;
}

const escapeText = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const block = (className: string): string =>
  `<span class="sk-block${className ? ` ${className}` : ''}" aria-hidden="true"></span>`;

const lines = (widths: string[]): string =>
  `<div class="sk-lines">${widths
    .map((width: string) => block(`sk-line ${width}`))
    .join('')}</div>`;

const metaCell = (): string =>
  `<div class="sk-meta-cell">${block('sk-meta-label')}${block('sk-meta-value')}</div>`;

const tableRow = (isHead: boolean): string =>
  `<div class="sk-table-row${isHead ? ' is-head' : ''}">${Array.from({ length: 4 })
    .map(() => block('sk-table-cell'))
    .join('')}</div>`;

export function reportSkeletonHTML(options: ReportSkeletonOptions = {}): string {
  const title: string = options.title ?? '正在准备分析';
  const subtitle: string = options.subtitle ?? '正在连接数据并确认分析范围。';
  const status: string = options.status ?? '准备中';

  return `
<div class="report-skeleton shimmer-sweep" aria-label="正在加载报告" aria-busy="true">
  <div class="sk-status">
    <span class="sk-status-dot" aria-hidden="true"></span>
    <div class="sk-status-copy">
      <b id="analysisTitle">${escapeText(title)}</b>
      <span id="analysisSubtitle">${escapeText(subtitle)}</span>
    </div>
    <span id="analysisStatus">${escapeText(status)}</span>
  </div>

  <div class="sk-hero">
    <div class="sk-hero-titles">
      ${block('sk-hero-title')}
      ${block('sk-hero-title is-short')}
    </div>
    <div class="sk-meta">
      ${metaCell()}${metaCell()}${metaCell()}${metaCell()}
    </div>
  </div>

  <div class="sk-nav">
    ${Array.from({ length: 9 })
      .map(() => block('sk-nav-pill'))
      .join('')}
  </div>

  <div class="sk-kpi">
    ${Array.from({ length: 4 })
      .map(() => block('sk-kpi-card'))
      .join('')}
  </div>

  <div class="sk-section">
    ${block('sk-heading')}
    ${lines(['sk-w-92', 'sk-w-78', 'sk-w-60'])}
    <div class="sk-charts">
      ${block('sk-chart')}${block('sk-chart')}
    </div>
  </div>

  <div class="sk-section">
    ${block('sk-heading')}
    ${lines(['sk-w-92', 'sk-w-78'])}
    <div class="sk-table">
      ${tableRow(true)}${tableRow(false)}${tableRow(false)}${tableRow(false)}${tableRow(false)}
    </div>
  </div>

  <div class="sk-section">
    ${block('sk-heading')}
    <div class="sk-minis">
      ${block('sk-mini')}${block('sk-mini')}${block('sk-mini')}${block('sk-mini')}
    </div>
  </div>
</div>`;
}

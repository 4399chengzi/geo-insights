import logoUrl from '@/assets/placeholder.svg';
import mascotUrl from '@/assets/placeholder.svg';
import { reportSkeletonHTML } from './reportSkeleton';

export const BASE = (process.env.CLIENT_BASE_PATH || '/').replace(/\/$/, '');

export const APP_SHELL_HTML = `
<div class="scroll-progress" id="scrollProgress" aria-hidden="true"></div>

  <header class="topbar" id="topbar">
    <div class="brand-lockup">
      <span class="app-icon"><img src="${logoUrl}" alt=""></span>
      <span class="brand-copy" aria-label="GEO 洞察 & 决策 智能体平台"><b>GEO 洞察 &amp; 决策</b><small>智能体平台</small></span>
    </div>
    <nav class="nav-dock" id="navDock" aria-label="报告章节导航"></nav>
    <div class="top-actions">
      <span class="period-pill">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v3M17 3v3M4.5 9.5h15M5.5 5h13a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/></svg>
        <span id="periodText">最近 30 天</span>
      </span>
    </div>
  </header>

  <div class="app-shell m3-page">
    <aside class="left-rail" aria-label="功能入口与连接设置">
      <section class="sidebar" aria-label="功能入口">
        <nav class="module-list" aria-label="功能入口">
          <a class="module-entry" href="${BASE}/dashboard">
            <span class="module-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z"/></svg>
            </span>
            <span class="module-copy"><b>数据看板</b><small>指标总览</small></span>
            <svg class="module-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
          </a>
          <button type="button" class="module-entry module-group" id="reportGroupToggle" aria-expanded="true" aria-controls="productList">
            <span class="module-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/><path d="M9.5 13h6M9.5 17h6"/></svg>
            </span>
            <span class="module-copy"><b>洞察报告</b><small>报告列表</small></span>
            <svg class="module-caret" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <nav class="product-list" id="productList"></nav>
          <button type="button" class="module-entry" id="sidebarDictEntry" aria-haspopup="dialog">
            <span class="module-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M4 5a2 2 0 0 1 2-2h6v18H6a2 2 0 0 1-2-2Zm8-2h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></svg>
            </span>
            <span class="module-copy"><b>指标字典</b><small>指标定义</small></span>
            <svg class="module-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
          </button>
        </nav>
      </section>
      <section class="connection-card" id="connectionCard" aria-label="开发者控制台" hidden>
        <a class="settings-entry dev-entry" id="developerEntry" href="${BASE}/developer">
          <span class="connection-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="m8 6-6 6 6 6"/><path d="m16 6 6 6-6 6"/></svg>
          </span>
          <span class="settings-label">开发者控制台</span>
          <svg class="settings-chevron" viewBox="0 0 24 24"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="m15 3h6v6"/><path d="M10 14 21 3"/></svg>
        </a>

      </section>
    </aside>

    <main class="main-content">
      <section class="context-bar" aria-live="polite">
        <div class="context-copy">
          <span class="eyebrow" id="reportEyebrow">NOVEMBER GEO REPORT</span>
          <h1 id="briefTitle">示例组A</h1>
        </div>
      </section>

      <section class="activity-sheet" id="activitySheet" aria-label="Agent 分析过程">
        <div class="activity-head"><b id="activityTitle">正在分析中</b><span id="activityCounter">第 1 步，共 5 步</span></div>
        <div class="activity-progress smooth-progress" aria-hidden="true"><i id="activityProgress"></i></div>
      </section>

      <section class="report-frame" id="report">
        ${reportSkeletonHTML({ title: '正在准备分析', subtitle: '正在连接数据并确认分析范围。', status: '准备中' })}
      </section>

      <section class="next-plan-frame" id="nextPlanFrame" aria-label="下一步计划" hidden>
        <div class="next-plan-head">
          <div class="next-plan-title-wrap">
            <b>下一步计划</b>
            <span class="next-plan-sub">本月计划将在下月重新分析时自动结合分析</span>
          </div>
          <span class="next-plan-side"><span class="next-plan-badge" id="nextPlanBadge" hidden>已填写</span><span class="next-plan-month" id="nextPlanMonth"></span></span>
        </div>
        <div class="next-plan-body" id="nextPlanBody"></div>
      </section>
    </main>

    <aside class="agent-rail" aria-label="Agent 状态与操作日志">
      <section class="mascot-panel" id="mascotPanel">
        <section class="mascot-chat-cloud" id="mascotChat" role="dialog" aria-modal="false" aria-label="向洞察助手大模型提问" hidden>
          <header class="mascot-chat-head">
            <img class="mascot-chat-avatar" src="${mascotUrl}" alt="">
            <div class="mascot-chat-title">
              <b>洞察助手大模型</b>
              <small id="mascotChatContext">示例组A · 11月 GEO 数据</small>
            </div>
            <button class="mascot-bubble-close" id="mascotChatClose" type="button" aria-label="关闭对话" title="关闭（Esc）">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
            </button>
          </header>
          <div class="mascot-ask-view" id="mascotAskView">
            <form class="mascot-chat-form" id="mascotChatForm">
              <textarea id="mascotChatInput" rows="1" maxlength="300" placeholder="想问什么…" aria-label="输入问题"></textarea>
              <button type="submit" id="mascotChatSend" aria-label="发送问题" title="发送（Enter）">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
              </button>
            </form>
            <small class="mascot-ask-tip">Enter 发送 · Shift + Enter 换行</small>
          </div>
          <div class="mascot-reply-view" id="mascotReplyView" aria-live="polite" hidden>
            <p class="mascot-reply-question" id="mascotReplyQuestion" hidden></p>
            <div class="mascot-reply-text" id="mascotReplyText"></div>
            <div class="mascot-reply-sources" id="mascotReplySources"></div>
            <footer><small id="mascotReplyBasis"></small><button type="button" id="mascotAskAgain">继续提问</button></footer>
          </div>
        </section>
        <div class="mascot-stage rail-mascot" id="mascotStage" data-state="idle" role="button" tabindex="0" aria-label="洞察助手大模型，点击向它提问" title="点击问问洞察助手大模型">
          <div class="mascot-effects" aria-hidden="true"><i></i><i></i><i></i></div>
          <img class="mascot-character" src="${mascotUrl}" alt="GEO 洞察助手大模型">
          <span class="mascot-message"><small>洞察助手大模型</small><b id="statusText">准备读取报告</b></span>
        </div>
      </section>
      <section class="operation-panel" aria-label="操作日志">
        <header class="operation-head">
          <div><span class="live-dot" aria-hidden="true"></span><b>操作日志</b></div>
          <small id="logStatus">准备中</small>
        </header>
        <div class="operation-log" id="operationLog" aria-live="polite">
          <div class="log-empty"><i>⌁</i><b>等待分析任务</b><span>选择产品后，这里会记录每一步。</span></div>
        </div>
      </section>
    </aside>
  </div>

  <div class="float-tools" id="floatTools" role="toolbar" aria-label="报告工具">
    <button class="float-btn" id="printBtn" disabled aria-label="打印 / PDF" data-label="打印 / PDF">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2M6 14h12v7H6z"/></svg>
    </button>
    <button class="float-btn" id="editReportBtn" disabled aria-label="编辑报告" data-label="编辑报告">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>
    </button>
    <button class="float-btn back-top" id="backTop" aria-label="回到顶部" data-label="回到顶部">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 10 7-7 7 7M12 3v18"/></svg>
    </button>
    <button class="float-btn" id="runBtn" aria-label="重新分析" data-label="重新分析">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v6h-6"/></svg>
    </button>
  </div>
  <div class="metric-popover" id="metricPopover" role="tooltip" aria-hidden="true"></div>
  <div class="toast" id="toast" role="status"></div>

  <div class="range-overlay" id="rangeOverlay" hidden>
    <form class="range-sheet" id="rangeForm" role="dialog" aria-modal="true" aria-label="选择分析范围">
      <header class="range-head">
        <div class="range-copy"><small>GEO ANALYSIS WINDOW</small><b>选择分析范围</b></div>
        <button class="glass-button icon-button" id="rangeClose" type="button" aria-label="关闭分析范围" title="关闭（Esc）">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </header>
      <div class="range-body">
        <p class="range-db-tip" id="rangeDbTip">正在读取数据库数据窗口…</p>
        <div class="range-chips" role="group" aria-label="快捷分析范围">
          <button class="range-chip active" type="button" data-days="all">全部数据</button>
          <button class="range-chip" type="button" data-days="30">最近 30 天</button>
          <button class="range-chip" type="button" data-days="14">最近 14 天</button>
          <button class="range-chip" type="button" data-days="7">最近 7 天</button>
        </div>
        <label class="range-field"><span>开始日期（YYYY-MM-DD）</span>
          <input type="text" id="rangeStart" autocomplete="off" placeholder="YYYY-MM-DD" maxlength="10" inputmode="numeric" aria-label="分析开始日期">
        </label>
        <label class="range-field"><span>结束日期（YYYY-MM-DD）</span>
          <input type="text" id="rangeEnd" autocomplete="off" placeholder="YYYY-MM-DD" maxlength="10" inputmode="numeric" aria-label="分析结束日期">
        </label>
        <p class="range-note" id="rangeError" role="alert" hidden></p>
      </div>
      <footer class="range-actions">
        <button class="range-cancel" id="rangeCancel" type="button">取消</button>
        <button class="primary-button range-confirm" id="rangeConfirm" type="submit"><span>开始分析</span></button>
      </footer>
    </form>
  </div>

  <div class="dict-overlay" id="dictOverlay" hidden>
    <div class="dict-sheet" role="dialog" aria-modal="true" aria-label="GEO 指标数据字典">
      <header class="dict-head">
        <div class="dict-copy">
          <b>GEO 指标数据字典</b>
        </div>
        <div class="dict-tools">
          <a class="glass-button dict-link" id="dictOpenTab" href="${BASE}/metrics" target="_blank" rel="noopener">新窗口打开</a>
          <button class="glass-button icon-button" id="dictClose" aria-label="关闭指标字典" title="关闭（Esc）">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
          </button>
        </div>
      </header>
      <iframe class="dict-frame" id="dictFrame" data-src="" title="GEO 指标数据字典" loading="lazy"></iframe>
    </div>
  </div>
`;

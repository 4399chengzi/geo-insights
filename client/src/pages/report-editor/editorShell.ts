import logoUrl from '@/assets/placeholder.svg';

export const BASE = (process.env.CLIENT_BASE_PATH || '/').replace(/\/$/, '');

export const EDITOR_SHELL_HTML = `
<header class="editor-toolbar">
    <div class="editor-brand">
      <span class="app-icon"><img src="${logoUrl}" alt=""></span>
      <div><b id="editorTitle">GEO 报告编辑器</b><small id="editorSubtitle">可直接修改正文并添加标记</small></div>
    </div>
    <div class="editor-tools" role="toolbar" aria-label="报告编辑工具">
      <button data-command="bold" title="加粗（Ctrl+B）"><b>B</b><span>加粗</span></button>
      <button data-command="underline" title="下划线（Ctrl+U）"><u>U</u><span>下划线</span></button>
      <button data-command="highlight" title="黄色高亮"><i class="highlight-swatch"></i><span>高亮</span></button>
      <button data-command="note" title="给选中的文字添加批注"><i class="note-icon">+</i><span>批注</span></button>
      <span class="tool-divider"></span>
      <button data-command="undo" title="撤销（Ctrl+Z）"><i>↶</i><span>撤销</span></button>
      <button data-command="redo" title="重做"><i>↷</i><span>重做</span></button>
    </div>
    <div class="editor-actions">
      <span class="save-state" id="saveState">已载入</span>
      <button class="editor-secondary" id="restoreBtn" type="button">恢复原稿</button>
      <button class="editor-secondary" id="printEditorBtn" type="button">打印 / PDF</button>
      <button class="editor-save" id="saveEditorBtn" type="button">保存编辑稿</button>
    </div>
  </header>
  <main class="editor-canvas">
    <div class="editor-tip"><span>编辑模式</span>点击报告中的文字即可直接修改；选中文字后可使用上方工具做标记或添加批注。</div>
    <article class="report-frame editor-report" id="editorReport" contenteditable="true" spellcheck="false" aria-label="可编辑的 GEO 报告"></article>
  </main>
  <div class="annotation-popover" id="annotationPopover" hidden></div>
  <div class="toast" id="editorToast" role="status"></div>
`;

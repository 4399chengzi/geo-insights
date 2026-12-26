import { showConfirm } from '@lark-apaas/client-toolkit';
import { buildReportHero, formatReportDate } from '../geo-agent/report-profiles';
const $ = (selector: string): any => document.querySelector(selector);
const params = new URLSearchParams(location.search);
const current = JSON.parse(localStorage.getItem('geo-report-current') || 'null');
const category = params.get('category') || current?.category || 'GEO';
const month = params.get('month') || current?.month || '2026-11';
const key = `${category}::${month}`;
const sourceKey = `geo-report-source:${key}`;
const draftKey = `geo-report-draft:${key}`;
let report: any = null;
let dirty = false;

let toastTimer: any = 0;
function toast(message: string) {
  const node = $('#editorToast');
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 1900);
}
function setState(message: string) {
  $('#saveState').textContent = message;
}
function loadReport() {
  const source = localStorage.getItem(sourceKey) || current?.html || '';
  if (source && !localStorage.getItem(sourceKey))
    localStorage.setItem(sourceKey, source);
  const rawHtml =
    localStorage.getItem(draftKey) ||
    source ||
    '<div class="error-state"><div class="error-card"><h2>没有找到可编辑的报告</h2><p>请返回 Agent 系统，等待报告加载完成后点击“全屏编辑”。</p></div></div>';
  report.innerHTML = rebuildEditorHero(rawHtml);
  $('#editorTitle').textContent = `${category} · GEO 报告编辑器`;
  $('#editorSubtitle').textContent = `${month} · 修改与标记仅保存在本机`;
  document.title = `${category} GEO 报告编辑器`;
}

function rebuildEditorHero(html: string): string {
  if (!/<section class="report-hero"/.test(html)) return html;
  const dateMatch = html.match(/<small>报告日期<\/small><b>([^<]*)<\/b>/);
  const monthLabel = /^\d{4}-\d{2}$/.test(month)
    ? `${Number(month.slice(0, 4))}年${Number(month.slice(5, 7))}月`
    : month;
  const hero = buildReportHero({
    category,
    fallbackSubject: category,
    periodText: monthLabel || '本期',
    reportDate: dateMatch ? dateMatch[1] : formatReportDate(new Date().toISOString()),
  });
  return html.replace(/<section class="report-hero">[\s\S]*?<\/section>/, hero);
}
function saveDraft() {
  localStorage.setItem(draftKey, report.innerHTML);
  dirty = false;
  setState('已保存到本机');
  toast('编辑稿已保存');
}
async function restoreSource() {
  const source = localStorage.getItem(sourceKey);
  if (!source) return toast('没有找到原稿');
  if (!await showConfirm('恢复原稿会覆盖当前编辑内容，是否继续？')) return;
  report.innerHTML = source;
  localStorage.removeItem(draftKey);
  dirty = false;
  setState('已恢复原稿');
  toast('已恢复原稿');
}
function applyCommand(command: string) {
  report.focus();
  if (command === 'highlight') document.execCommand('hiliteColor', false, '#ffe781');
  else if (['bold', 'underline', 'undo', 'redo'].includes(command))
    document.execCommand(command, false, null);
  else if (command === 'note') addAnnotation();
  dirty = true;
  setState('有未保存修改');
}
function addAnnotation() {
  const selection = getSelection();
  if (!selection || selection.isCollapsed) return toast('请先选中需要批注的文字');
  const note = prompt('请输入批注内容：');
  if (!note) return;
  const range = selection.getRangeAt(0);
  if (!report.contains(range.commonAncestorContainer))
    return toast('请在报告正文中选择文字');
  const span = document.createElement('span');
  span.className = 'editor-annotation';
  span.dataset.note = note;
  span.title = note;
  try {
    range.surroundContents(span);
  } catch (error) {
    span.appendChild(range.extractContents());
    range.insertNode(span);
  }
  selection.removeAllRanges();
}

export function mountReportEditor(): () => void {
  report = $('#editorReport');
  if (!report) return () => undefined;

  document
    .querySelectorAll<HTMLButtonElement>('[data-command]')
    .forEach((button) => {
      button.addEventListener('mousedown', (event) => event.preventDefault());
      button.addEventListener('click', () => applyCommand(button.dataset.command));
    });
  report.addEventListener('input', () => {
    dirty = true;
    setState('有未保存修改');
  });
  report.addEventListener('click', (event) => {
    const mark = event.target.closest('.editor-annotation'),
      pop = $('#annotationPopover');
    if (!mark) {
      pop.hidden = true;
      return;
    }
    pop.textContent = mark.dataset.note || mark.title || '批注';
    pop.hidden = false;
    const rect = mark.getBoundingClientRect();
    pop.style.left = `${Math.min(innerWidth - pop.offsetWidth - 12, Math.max(12, rect.left))}px`;
    pop.style.top = `${Math.min(innerHeight - pop.offsetHeight - 12, rect.bottom + 8)}px`;
  });
  $('#saveEditorBtn').addEventListener('click', saveDraft);
  $('#restoreBtn').addEventListener('click', restoreSource);
  $('#printEditorBtn').addEventListener('click', () => print());
  const onKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      saveDraft();
    }
  };
  const onBeforeUnload = (event) => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('beforeunload', onBeforeUnload);
  loadReport();

  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('beforeunload', onBeforeUnload);
  };
}

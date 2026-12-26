import { resolveAppUrl } from '@lark-apaas/client-toolkit/utils/resolveAppUrl';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { BASE } from './appShell';
import { CATEGORIES, REPORT_WINDOWS, RANGE_LABEL, askFeishuAI, DEMO_SETTINGS, fetchGeoStatus, fetchGeoProducts, fetchGeoOverview, fetchGeoTrend, fetchGeoBrief, fetchLatestGenerated, saveGeneratedReport, fetchDevSettings, fetchDevPromptTemplate, fetchDevAccess, fetchMetricDictionary, fetchCitationStats, fetchReportAccess } from './data';
import { startGeoAnalyze, fetchGeoAnalyzeStatus, fetchGeoAnalyzeReport, backfillReportIntros, fetchNextPlan, saveNextPlan } from './data';
import type { ReportWindow } from './data';
import { buildReportPrompt, computeBriefStats, renderReportPrompt } from './reportPrompt';
import { buildMascotQaPrompt, extractMascotQaAnswer } from './mascotPrompt';
import { renderReportHtml, escapeHtml } from './reportTemplate';
import { stripPpUnits } from './text-format';
import { buildReportHero, formatReportDate } from './report-profiles';
import { reportSkeletonHTML } from './reportSkeleton';
import type { GeoAnalyzeReportResponse, GeoAnalyzeRequest, GeoAnalyzeStatusResponse, GeoAnalysis, GeoDataStatus, GeoDevAdvancedConfig, GeoOverview, GeoReportBrief, GeoSourceDistributionItem, GeoTrendPoint } from '@shared/api.interface';
import type { MetricDicGroup, MetricDicItem, MetricDictionaryResponse } from '@shared/api.interface';

const state={category:'示例组A',month:'last30',monthLabel:'最近 30 天',rangeLabel:'',categories:[] as string[],busy:false,initial:true,logPhase:-1,windows:REPORT_WINDOWS,editableCategories:[] as string[]};
const $=(selector:string):any=>document.querySelector(selector);
const analysisPhases=[
  {
    label:'锁定产品与月份',caption:'确保数据不串组',title:'正在确认分析范围',status:'范围确认中',mascot:'正在锁定产品范围',
    subtitle:'先把产品和时间范围锁定，避免不同业务组、不同月份的数据混在一起。',
    tasks:['核对当前产品业务组','锁定最近 30 天数据','确认报告使用统一指标口径'],
    why:'分析边界不清，结论就可能张冠李戴。',result:'得到只属于当前产品、最近 30 天的分析数据集。'
  },
  {
    label:'筛选有效分析样本',caption:'先确保数据可信',title:'正在筛选有效分析样本',status:'数据处理中',mascot:'正在清洗有效样本',
    subtitle:'正在排除失败、空白和不完整回答，只保留能够支撑判断的数据。',
    tasks:['检查采集任务和运行状态','剔除空白、失败与异常回答','整理各 AI 平台的有效样本'],
    why:'采集失败不等于品牌表现差，必须先分开。',result:'得到可用于计算指标的干净样本，并保留数据覆盖情况。'
  },
  {
    label:'计算核心 GEO 指标',caption:'把品牌表现算清楚',title:'正在计算核心 GEO 指标',status:'指标计算中',mascot:'正在计算 GEO 指标',
    subtitle:'把品牌“被看见”、“被推荐”和“相对竞争位置”分开计算。',
    tasks:['计算品牌提及与明确推荐','比较排名、Top-3 与监测声量份额','逐项核对 13 个指标的分子与分母'],
    why:'不同指标回答的业务问题不同，不能混成一个综合分。',result:'得到可比较、可追溯的核心指标与计算依据。'
  },
  {
    label:'识别竞品与内容机会',caption:'找出最值得改的地方',title:'正在识别竞品与内容机会',status:'机会识别中',mascot:'正在寻找竞品机会',
    subtitle:'正在找出品牌落后在哪里，以及哪些问题最值得优先优化。',
    tasks:['识别高频竞品与关键差距','检查引用来源与内容空缺','筛选影响最大的优先优化问题'],
    why:'不是每个问题都需要立即投入，要先找业务影响最大的差距。',result:'得到竞品差距、内容空缺和建议优先级。'
  },
  {
    label:'AI 生成决策报告',caption:'把数据变成行动',title:'AI正在生成决策报告',status:'AI分析中',mascot:'AI正在整理决策报告',
    subtitle:'AI正在把数据库事实整理成业务能直接使用的洞察、决策和行动路线。',
    tasks:['组织核心结论与执行摘要','形成竞品与内容优化建议','生成三阶段行动路线图'],
    why:'仅有数字不能直接支持决策，还需要说清优先级和下一步。',result:'得到一份包含现状、问题、竞品、策略、路线图与风险控制的决策报告。'
  }
];
const productSubtitles=['男性健康','睡眠领域','鼻炎领域','脾胃领域','抗过敏','皮肤真菌','中药滋补'];
const mascotState={timer:0 as any,idleTimer:0 as any,lastIdle:-1};
const mascotIdleMoves=[
  {state:'idle-peek',message:'我来看看报告有没有新变化',duration:1800},
  {state:'idle-hop',message:'数据也要活动一下呀',duration:1450},
  {state:'idle-look',message:'我在观察哪些指标最值得关注',duration:2100},
  {state:'idle-nod',message:'口径清楚，结论才会更稳',duration:1750},
  {state:'idle-stretch',message:'伸个懒腰，继续看数据',duration:1900}
];
const connectionState={loaded:false};
let liveStatus:GeoDataStatus|null=null;
let devAdvanced:GeoDevAdvancedConfig={autoRun:true,useCache:true};
const DEV_SETTINGS_TTL_MS=10_000;
let devAdvancedFetchedAt=0;
async function syncDevAdvanced(){
  if(devAdvancedFetchedAt&&Date.now()-devAdvancedFetchedAt<DEV_SETTINGS_TTL_MS&&devAdvanced)return devAdvanced;
  const settings=await fetchDevSettings();
  if(settings)devAdvanced=settings.advanced;
  devAdvancedFetchedAt=Date.now();
  return devAdvanced;
}
async function fetchPromptOverride(){const prompt=await fetchDevPromptTemplate();return prompt&&prompt.customized?prompt.content:null;}
function idleReportView(){return `<div class="error-state"><div class="error-card"><div class="error-icon">…</div><h2>自动分析已关闭</h2><p>开发者设置中关闭了进入自动分析。点击下方按钮或右下角「重新分析」开始生成报告。</p><button class="retry-button" id="startRunBtn">开始分析</button></div></div>`;}
function showIdleView(){if(!$('#report'))return;$('#report').innerHTML=idleReportView();$('#nextPlanFrame').hidden=true;$('#startRunBtn')?.addEventListener('click',()=>runOne(false),{once:true});}
function noAccessReportView(message){return `<div class="error-state"><div class="error-card"><div class="error-icon">!</div><h2>暂无可访问的产品报告</h2><p>${esc(message)}</p></div></div>`;}
function showNoAccessView(message){const node=$('#report');if(!node)return;node.innerHTML=noAccessReportView(message);setMascotState('reading',message,0,message);}
const mascotChatState={open:false,busy:false,view:'ask',current:null,histories:new Map()};

function esc(value){return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))}
function tapFeedback(){if(navigator.vibrate)navigator.vibrate(8)}
let toastTimer:any=0;
function toast(message){const node=$('#toast');if(!node)return;node.textContent=message;node.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove('show'),2100)}

function renderConnectionStatus(data:any={}){
  const dbOk=Boolean(data.database_configured);
  $('#dbStatusDot')?.classList.toggle('ok',dbOk);
  if($('#dbStatusText'))$('#dbStatusText').textContent=dbOk?'已接入':'待配置';
}

async function loadConnectionSettings(){
  liveStatus=await fetchGeoStatus();
  const data={...DEMO_SETTINGS,database_configured:Boolean(liveStatus)};
  renderConnectionStatus(data);connectionState.loaded=true;
  return data;
}

function scheduleMascotIdle(delay=0){
  clearTimeout(mascotState.idleTimer);
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const wait=delay||7000+Math.round(Math.random()*6500);
  mascotState.idleTimer=setTimeout(()=>{
    const stage=$('#mascotStage');
    if(!stage||state.busy||document.hidden||stage.dataset.state!=='idle')return scheduleMascotIdle(3500);
    let index=Math.floor(Math.random()*mascotIdleMoves.length);
    if(index===mascotState.lastIdle)index=(index+1)%mascotIdleMoves.length;
    mascotState.lastIdle=index;
    const move=mascotIdleMoves[index];
    setMascotState(move.state,move.message,move.duration,'我在这，随时帮你');
  },wait);
}

function setMascotState(name,message,duration=0,fallbackMessage='我在这，随时帮你'){
  const stage=$('#mascotStage'),label=$('#statusText');
  if(!stage||!label)return;
  clearTimeout(mascotState.timer);
  clearTimeout(mascotState.idleTimer);
  stage.dataset.state='reset';
  stage.classList.remove('state-changed');
  void stage.offsetWidth;
  stage.dataset.state=name;
  stage.classList.add('state-changed');
  label.textContent=message;
  if(duration>0)mascotState.timer=setTimeout(()=>setMascotState('idle',fallbackMessage),duration);
  else if(name==='idle')scheduleMascotIdle(mascotState.lastIdle<0?3600:0);
}

function mascotChatKey(category=state.category){return `${category}::${state.month}`}
function mascotChatHistory(category=state.category){
  const key=mascotChatKey(category);
  if(!mascotChatState.histories.has(key))mascotChatState.histories.set(key,[]);
  return mascotChatState.histories.get(key);
}

function mascotChatSourceHTML(sources=[]){
  const safe=sources.filter(item=>/^https?:\/\//i.test(String(item?.url||''))).slice(0,3);
  if(!safe.length)return '';
  return safe.map((item,index)=>`<a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" title="${esc(item.title||item.url)}">↗ ${index+1} ${esc(item.title||'公开来源')}</a>`).join('');
}

function renderMascotChat(){
  const ask=$('#mascotAskView'),reply=$('#mascotReplyView'),text=$('#mascotReplyText');
  const sources=$('#mascotReplySources'),basis=$('#mascotReplyBasis'),context=$('#mascotChatContext');
  const question=$('#mascotReplyQuestion'),send=$('#mascotChatSend');
  if(!ask||!reply||!text)return;
  if(context)context.textContent=`${state.category} · ${state.rangeLabel||state.monthLabel}`;
  if(send)send.disabled=mascotChatState.busy;
  const asking=mascotChatState.view==='ask';
  ask.hidden=!asking;reply.hidden=asking;
  if(asking)return;
  const current=mascotChatState.current||{};
  if(question){question.textContent=current.question||'';question.hidden=!current.question}
  if(mascotChatState.view==='thinking'){
    text.className='mascot-reply-text thinking';
    text.innerHTML='<i></i><i></i><i></i>';
    if(sources)sources.innerHTML='';
    if(basis)basis.textContent='正在查阅本期 GEO 数据…';
  }else{
    text.className=`mascot-reply-text${current.error?' error':''}`;
    text.textContent=current.content||'暂时没有找到足够依据。';
    if(sources)sources.innerHTML=mascotChatSourceHTML(current.sources||[]);
    if(basis)basis.textContent=current.error?'可以稍后再试':(current.basis||'依据：本期GEO数据库');
  }
}

function backToMascotAsk(){
  if(mascotChatState.busy)return;
  mascotChatState.view='ask';mascotChatState.current=null;renderMascotChat();
  setTimeout(()=>$('#mascotChatInput')?.focus(),60);
}

function openMascotChat(){
  const chat=$('#mascotChat');if(!chat)return;
  mascotChatState.open=true;mascotChatState.view='ask';mascotChatState.current=null;chat.hidden=false;
  document.body.classList.add('mascot-chat-open');
  renderMascotChat();tapFeedback();
  if(!mascotChatState.busy)setMascotState('chat-open','想问我什么？');
  setTimeout(()=>$('#mascotChatInput')?.focus(),120);
}

function closeMascotChat(){
  const chat=$('#mascotChat');if(!chat||chat.hidden)return;
  mascotChatState.open=false;chat.hidden=true;document.body.classList.remove('mascot-chat-open');
  if(!mascotChatState.busy)setMascotState(state.busy?'analyzing':'idle',state.busy?`正在分析${state.category}`:'我在这，随时帮你');
  $('#mascotStage')?.focus();
}

function toggleMascotChat(){
  if(mascotChatState.open)closeMascotChat();else openMascotChat();
}

function syncMascotChatCategory(){
  mascotChatState.view='ask';mascotChatState.current=null;
  if($('#mascotChatContext'))$('#mascotChatContext').textContent=`${state.category} · ${state.rangeLabel||state.monthLabel}`;
  if(mascotChatState.open)renderMascotChat();
}

function resizeMascotInput(){
  const input=$('#mascotChatInput');if(!input)return;
  input.style.height='auto';input.style.height=`${Math.min(78,input.scrollHeight)}px`;
}

async function askMascot(questionOverride=''){
  const input=$('#mascotChatInput');
  const question=String(questionOverride||input?.value||'').trim();
  if(!question||mascotChatState.busy)return;
  const category=state.category,key=mascotChatKey(category),history=mascotChatHistory(category);
  const prior=history.filter(item=>!item.error).slice(-8).map(item=>({role:item.role,content:item.content}));
  history.push({role:'user',content:question});
  if(input){input.value='';resizeMascotInput()}
  mascotChatState.busy=true;mascotChatState.view='thinking';mascotChatState.current={question};renderMascotChat();
  setMascotState('chat-thinking','我先查查数据和资料');
  try{
    const reportText=String($('#report')?.innerText||'').replace(/\s+/g,' ').trim().slice(0,3000);
    let dbFacts='实时指标读取失败，本期请以报告节选为准。';
    const win=(state.windows||{})[category];
    try{
      const ov=win?await fetchGeoOverview(category,win.start,win.end):null;
      if(ov)dbFacts=`有效回答 ${ov.voice.denominator} 条；品牌提及率 ${ratio(ov.mentionRate.numerator,ov.mentionRate.denominator)}；Top-3 覆盖 ${ratio(ov.top3Coverage.numerator,ov.top3Coverage.denominator)}；首位覆盖 ${ratio(ov.firstRankCoverage.numerator,ov.firstRankCoverage.denominator)}；明确推荐 ${ratio(ov.recommendation.numerator,ov.recommendation.denominator)}；态度 正面${ov.attitude.positive}/中性${ov.attitude.neutral}/负面${ov.attitude.negative}；内容机会 ${ov.opportunity.numerator}`;
    }catch(error){logger.warn('实时指标读取失败，问答仅使用报告节选')}
    if(win){
      try{
        const cs=await fetchCitationStats(category,win.start,win.end);
        if(cs&&cs.citationTotal>0&&cs.items.length){
          const top=cs.items.slice(0,3).map((item:GeoSourceDistributionItem)=>`${item.label} ${item.count}次（${item.share.toFixed(1)}%）`).join('、');
          const citationFacts=`引用来源分布（口径：去重“回答—URL”引用对，四大AI平台合并统计，共 ${cs.citationTotal} 次引用）Top3：${top}`;
          dbFacts=dbFacts.startsWith('实时指标读取失败')?citationFacts:`${dbFacts}；${citationFacts}`;
        }
      }catch(error){logger.warn('引用来源统计读取失败，问答不含引用来源事实')}
    }
    const prompt=buildMascotQaPrompt({
      category,
      windowLabel:windowText(category),
      dbFacts,
      reportDigest:reportText,
      history:prior,
      question,
    });
    const target=mascotChatState.histories.get(key)||history;
    const full=await askFeishuAI(prompt);
    const qa=extractMascotQaAnswer(full);
    const answer={role:'assistant',content:qa.answer,sources:qa.sources,basis:qa.basis};
    target.push(answer);
    if(category===state.category){
      mascotChatState.view='reply';mascotChatState.current={...answer,question};
      addOperationLog('洞察助手大模型已回答',question.length>24?`${question.slice(0,24)}…`:question,'done');
      setMascotState('chat-speaking','找到答案啦');
      clearTimeout(mascotState.timer);
      mascotState.timer=setTimeout(()=>setMascotState(mascotChatState.open?'chat-open':'idle',mascotChatState.open?'还想知道什么？':'我在这，随时帮你'),1450);
    }
  }catch(error){
    logger.error('mascot AI call failed',{pluginInstanceId:'geo_insight_mascot_qa_1',actionKey:'textGenerate',outputMode:'stream',inputKeys:['prompt'],error:String(error)});
    const target=mascotChatState.histories.get(key)||history;
    const answer={role:'assistant',content:error.message||'暂时回答不了，请稍后再试。',error:true};
    target.push(answer);
    if(category===state.category){mascotChatState.view='reply';mascotChatState.current={...answer,question};setMascotState('error','这次没查到，稍后再试',1800)}
  }finally{
    mascotChatState.busy=false;
    if(category===state.category&&mascotChatState.open)renderMascotChat();
  }
}

function logTime(){
  return new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date());
}

function clearOperationLog(){
  state.logPhase=-1;
  const log=$('#operationLog');
  if(log)log.innerHTML='';
  if($('#logStatus'))$('#logStatus').textContent='分析中';
}

function syncPhaseWindow(){
  const range=windowText();
  const p0=analysisPhases[0];
  if(!p0)return;
  p0.label='锁定产品与时间范围';
  p0.subtitle=`先把产品和时间范围锁定，本次分析窗口为 ${range}。`;
  p0.tasks=['核对当前产品业务组',`锁定 ${range} 的数据`,'确认报告使用统一指标口径'];
  p0.result=`得到只属于当前产品、${range} 的分析数据集。`;
}

function windowText(category=state.category){
  const cat=category||state.category;
  const w=(state.windows||{})[cat];
  if(w&&w.start)return `${w.start} 至 ${w.end}`;
  return state.rangeLabel||'--';
}

function addOperationLog(title,detail,status='running',key=''){
  const log=$('#operationLog');
  if(!log)return null;
  const row=document.createElement('article');
  row.className=`log-item ${status}`;
  if(key)row.dataset.key=key;
  row.innerHTML=`<i class="log-state">${status==='done'?'✓':status==='error'?'!':'•'}</i><div class="log-copy"><b>${esc(title)}</b><span>${esc(detail)}</span><time>${logTime()}</time></div>`;
  log.appendChild(row);
  log.scrollTo({top:log.scrollHeight,behavior:'smooth'});
  return row;
}

function updatePhaseLog(phaseIndex,activeTask=0){
  const phase=analysisPhases[phaseIndex],log=$('#operationLog');
  if(!phase||!log)return;
  log.querySelectorAll('.log-item.running').forEach(row=>{
    row.classList.remove('running');row.classList.add('done');
    row.querySelector('.log-state').textContent='✓';
  });
  let row=log.querySelector(`[data-key="phase-${phaseIndex}"]`);
  const detail=phase.tasks[Math.min(activeTask,phase.tasks.length-1)];
  if(!row)row=addOperationLog(phase.label,detail,'running',`phase-${phaseIndex}`);
  else{
    row.className='log-item running';
    row.querySelector('.log-state').textContent='•';
    row.querySelector('.log-copy span').textContent=detail;
    row.querySelector('time').textContent=logTime();
  }
  state.logPhase=Math.max(state.logPhase,phaseIndex);
}

function completeOperationLog(cached=false){
  const log=$('#operationLog');
  if(!log)return;
  if(cached){
    log.innerHTML='';
    addOperationLog('读取上次报告',`${state.category} · ${windowText()}`,'done');
    addOperationLog('报告缓存命中','本次直接展示上次分析生成的报告，没有重复调用分析。','done');
    addOperationLog('报告展示完成','指标、竞品与行动建议已加载。','done');
  }else{
    analysisPhases.forEach((phase,index)=>{
      let row=log.querySelector(`[data-key="phase-${index}"]`);
      if(!row)row=addOperationLog(phase.label,phase.result,'done',`phase-${index}`);
      row.className='log-item done';
      row.querySelector('.log-state').textContent='✓';
      row.querySelector('.log-copy span').textContent=phase.result;
    });
  }
  if($('#logStatus'))$('#logStatus').textContent='已完成';
  log.scrollTo({top:log.scrollHeight,behavior:'smooth'});
}

const PRODUCT_ICONS={
  '示例组A':'<svg viewBox="0 0 24 24"><path d="M3 12h4l2-5 4 10 2-5h6"/></svg>',
  '示例组B':'<svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/><path d="M17.5 4.2l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5Z"/></svg>',
  '示例组C':'<svg viewBox="0 0 24 24"><path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h15a3 3 0 1 1-3 3"/><path d="M3 16h8"/></svg>',
  '示例组D':'<svg viewBox="0 0 24 24"><path d="M4 10h16a8 8 0 0 1-16 0Z"/><path d="M9.5 6.5c0-.9.8-1.3.8-2.2M14 6.5c0-.9.8-1.3.8-2.2"/></svg>',
  '示例组E':'<svg viewBox="0 0 24 24"><path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6l7-3Z"/><path d="m9.5 12 1.8 1.8 3.4-3.6"/></svg>',
  '示例组F':'<svg viewBox="0 0 24 24"><path d="M12 3s6 6.4 6 10.4A6 6 0 0 1 6 13.4C6 9.4 12 3 12 3Z"/></svg>',
  '示例组G':'<svg viewBox="0 0 24 24"><path d="M12 21V9"/><path d="M12 12c0-4 3-7 7-7 0 4-3 7-7 7Z"/><path d="M12 15.5c0-3-2.5-5.5-5.5-5.5 0 3 2.5 5.5 5.5 5.5Z"/></svg>'
};
const FALLBACK_ICON='<svg viewBox="0 0 24 24"><path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6l7-3Z"/></svg>';
const PRODUCT_SUBTITLES: Record<string,string> = {};
const ORDER_KEY='geo.productOrder';
const LAST_KEY='geo.lastCategory';

function applySavedOrder(list){
  try{
    const saved=JSON.parse(localStorage.getItem(ORDER_KEY)||'[]');
    if(!Array.isArray(saved)||!saved.length)return list.slice();
    const known=list.filter(name=>saved.includes(name)).sort((a,b)=>saved.indexOf(a)-saved.indexOf(b));
    const rest=list.filter(name=>!saved.includes(name));
    return [...known,...rest];
  }catch(error){return list.slice()}
}
function saveOrder(){
  try{localStorage.setItem(ORDER_KEY,JSON.stringify(state.categories))}catch(error){}
}

let dragging=false,dragIndex=-1;

function renderProducts(){
  const list=state.categories;
  $('#productList').innerHTML=list.map((name,index)=>`
    <button class="product ${name===state.category?'active':''}" data-category="${esc(name)}"
      data-index="${index}" draggable="true" aria-pressed="${name===state.category}">
      <span class="product-icon">${PRODUCT_ICONS[name]||FALLBACK_ICON}</span>
      <span class="product-copy"><b>${esc(name)}</b>${PRODUCT_SUBTITLES[name]?`<small>${PRODUCT_SUBTITLES[name]}</small>`:''}</span>
      <span class="product-check"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12 4 4 8-9"/></svg></span>
    </button>`).join('');
  bindProductEvents();
}

function canEditNow():boolean{return state.editableCategories.includes(state.category)}
function applyEditButtons(){
  const canEdit=canEditNow();
  const run=$('#runBtn'),edit=$('#editReportBtn');
  if(run)run.style.display=canEdit?'':'none';
  if(edit)edit.style.display=canEdit?'':'none';
}

function planMonthLabel(month:string):string{
  const year=month.slice(0,4);const mon=Number(month.slice(5,7));
  return mon?`${year}年${mon}月`:month;
}

let nextPlanToken=0;
async function renderNextPlan(){
  const frame=$('#nextPlanFrame');
  if(!frame)return;
  const token=++nextPlanToken;
  const category=state.category;
  const plan=await fetchNextPlan(category);
  if(token!==nextPlanToken)return;
  if(!plan){frame.hidden=true;return}
  frame.hidden=false;
  const badge=$('#nextPlanBadge');
  if(badge)badge.hidden=!plan.content;
  const monthEl=$('#nextPlanMonth');
  if(monthEl)monthEl.textContent=`${planMonthLabel(plan.planMonth)}计划`;
  const body=$('#nextPlanBody');
  const updated=plan.updatedAt?`最近更新：${plan.updatedAt.slice(0,10)}`:'';
  const editable=canEditNow();
  if(editable&&!plan.content){
    renderNextPlanEditor(body,plan,updated);
    return;
  }
  body.innerHTML=plan.content
    ?`<p class="next-plan-text">${esc(plan.content)}</p>`+
      (updated?`<p class="next-plan-meta">${esc(updated)}</p>`:'')+
      (editable?`<div class="next-plan-actions"><button type="button" class="next-plan-edit" id="nextPlanEdit">编辑计划</button></div>`:'')
    :`<p class="next-plan-empty">本月尚未填写下一步计划。</p>`;
  const editBtn=$('#nextPlanEdit');
  if(editBtn)editBtn.addEventListener('click',()=>renderNextPlanEditor(body,plan,updated,true));
}

function renderNextPlanEditor(body:HTMLElement,plan:{content:string|null,planMonth:string,updatedAt:string|null},updated:string,focusInput=false){
  body.innerHTML=
    `<textarea class="next-plan-textarea" id="nextPlanInput" rows="6" maxlength="5000" placeholder="填写本月下一步计划：重点动作、待补内容、复测指标等。本月重复保存会覆盖已有计划，下月重新分析时将自动结合本计划。" aria-label="编辑下一步计划"></textarea>`+
    `<div class="next-plan-actions"><button type="button" class="next-plan-save" id="nextPlanSave">保存计划</button><button type="button" class="next-plan-cancel" id="nextPlanCancel">取消</button><span class="next-plan-meta" id="nextPlanMeta">${esc(updated)}</span></div>`;
  const input=$('#nextPlanInput') as HTMLTextAreaElement;
  input.value=plan.content||'';
  if(focusInput)input.focus();
  const saveBtn=$('#nextPlanSave') as HTMLButtonElement;
  saveBtn.addEventListener('click',async()=>{
    const content=input.value.trim();
    if(!content){toast('计划内容不能为空');return}
    saveBtn.disabled=true;
    try{
      const saved=await saveNextPlan(state.category,content);
      toast(`${planMonthLabel(saved.planMonth)}计划已保存`);
      void renderNextPlan();
    }catch(error){
      const message=error instanceof Error?error.message:'保存失败，请重试';
      toast(message);
      logger.error('下一步计划保存失败',error);
      saveBtn.disabled=false;
    }
  });
  $('#nextPlanCancel').addEventListener('click',()=>void renderNextPlan());
}

function bindProductEvents(){
  const buttons=[...document.querySelectorAll<HTMLElement>('.product')];
  buttons.forEach((button,index)=>{
    button.addEventListener('click',()=>{
      if(dragging||state.busy||button.dataset.category===state.category)return;
      tapFeedback();
      state.category=button.dataset.category;
      try{localStorage.setItem(LAST_KEY,state.category)}catch(error){}
      $('#briefTitle').textContent=state.category;
      applyEditButtons();
      syncMascotChatCategory();
      renderProducts();
      setBusy(true);
      setMascotState('switching',`去看看${state.category}`,0);
      setTimeout(()=>{setBusy(false);if(devAdvanced.autoRun){runOne(false)}else showIdleView()},360);
    });

    button.addEventListener('dragstart',event=>{
      dragging=true;dragIndex=index;
      button.classList.add('dragging');
      event.dataTransfer.effectAllowed='move';
      try{event.dataTransfer.setData('text/plain',String(index))}catch(error){}
    });
    button.addEventListener('dragend',()=>{
      button.classList.remove('dragging');
      buttons.forEach(item=>item.classList.remove('drag-over'));
      setTimeout(()=>{dragging=false;dragIndex=-1},80);
    });
    button.addEventListener('dragover',event=>{
      if(dragIndex<0)return;
      event.preventDefault();
      event.dataTransfer.dropEffect='move';
      buttons.forEach(item=>item.classList.toggle('drag-over',item===button&&item!==buttons[dragIndex]));
    });
    button.addEventListener('dragleave',()=>button.classList.remove('drag-over'));
    button.addEventListener('drop',event=>{
      event.preventDefault();
      if(dragIndex<0||dragIndex===index){button.classList.remove('drag-over');return}
      const next=state.categories.slice();
      const [moved]=next.splice(dragIndex,1);
      next.splice(index,0,moved);
      state.categories=next;
      saveOrder();
      renderProducts();
      toast('顺序已保存');
    });
  });
}

function timelineHTML(activeIndex=0){
  return analysisPhases.map((phase,index)=>`
    <div class="analysis-step ${index<activeIndex?'done':index===activeIndex?'running':'pending'}" data-phase="${index}">
      <i>${index<activeIndex?'✓':index+1}</i>
      <span><b>${esc(phase.label)}</b><small>${esc(phase.caption)}</small></span>
    </div>`).join('');
}

function taskListHTML(phase,activeTask=0){
  return phase.tasks.map((task,index)=>{
    const status=index<activeTask?'done':index===activeTask?'running':'pending';
    return `<div class="analysis-task ${status}"><i>${status==='done'?'✓':index+1}</i><span>${esc(task)}</span>${status==='running'?'<em><b></b><b></b><b></b></em>':''}</div>`;
  }).join('');
}

function renderAnalysisPhase(phaseIndex=0,activeTask=0){
  const phase=analysisPhases[phaseIndex];
  if(!phase)return;
  document.querySelectorAll('.analysis-step').forEach((row,index)=>{
    row.className=`analysis-step ${index<phaseIndex?'done':index===phaseIndex?'running':'pending'}`;
    row.querySelector('i').textContent=String(index<phaseIndex?'✓':index+1);
  });
  if($('#analysisTitle'))$('#analysisTitle').textContent=phase.title;
  if($('#analysisSubtitle'))$('#analysisSubtitle').textContent=phase.subtitle;
  if($('#analysisStatus'))$('#analysisStatus').textContent=phase.status;
  if($('#analysisTaskList'))$('#analysisTaskList').innerHTML=taskListHTML(phase,activeTask);
  if($('#analysisWhy'))$('#analysisWhy').textContent=phase.why;
  if($('#analysisResult'))$('#analysisResult').textContent=phase.result;
  if($('#activityCounter'))$('#activityCounter').textContent=`第 ${phaseIndex+1} 步，共 ${analysisPhases.length} 步`;
  setActivityProgress((phaseIndex+1)/analysisPhases.length);
  updatePhaseLog(phaseIndex,activeTask);
  setMascotState(phaseIndex<2?'reading':'analyzing',phase.mascot);
}

function resetTrace(){
  if($('#activityCounter'))$('#activityCounter').textContent=`第 1 步，共 ${analysisPhases.length} 步`;
  resetActivityProgress();
  if($('#analysisTimeline'))$('#analysisTimeline').innerHTML=timelineHTML(0);
  if($('#analysisTitle'))renderAnalysisPhase(0,0);
}

function startProgress(){
  let phaseIndex=0,activeTask=0;
  renderAnalysisPhase(phaseIndex,activeTask);
  return setInterval(()=>{
    activeTask+=1;
    if(activeTask>=analysisPhases[phaseIndex].tasks.length){
      if(phaseIndex<analysisPhases.length-1){phaseIndex+=1;activeTask=0}
      else{activeTask=analysisPhases[phaseIndex].tasks.length-1}
    }
    renderAnalysisPhase(phaseIndex,activeTask);
  },1150);
}

function finishProgress(){
  document.querySelectorAll('.analysis-step').forEach(row=>{row.className='analysis-step done';row.querySelector('i').textContent='✓'});
  document.querySelectorAll('.analysis-task').forEach(row=>{row.className='analysis-task done';row.querySelector('i').textContent='✓';row.querySelector('em')?.remove()});
  if($('#activityCounter'))$('#activityCounter').textContent='分析完成';
  setActivityProgress(1);
}

/* 真实进度条：只在真实事件发生时推进（请求返回 / AI 章节产出），不做定时器推进。
   填充条整条用 transform 位移到目标位置，600ms 过渡补平；过渡途中来了新进度，
   由 CSS 过渡从当前所在位置接着挪。 */
const AI_REPORT_SECTIONS=9;

function setActivityProgress(ratio:number,counterText?:string){
  const fill=$('#activityProgress');
  if(fill)fill.style.transform=`translateX(${((Math.min(1,Math.max(0,ratio))-1)*100).toFixed(2)}%)`;
  if(counterText!==undefined){const counter=$('#activityCounter');if(counter)counter.textContent=counterText;}
}

function resetActivityProgress(counterText?:string){
  const fill=$('#activityProgress');
  if(fill){
    fill.style.transition='none';
    fill.style.transform='translateX(-100%)';
    void fill.offsetWidth;
    fill.style.transition='';
  }
  if(counterText!==undefined){const counter=$('#activityCounter');if(counter)counter.textContent=counterText;}
}

function setAnalysisStatus(title:string,subtitle:string,status:string){
  const titleNode=$('#analysisTitle');if(titleNode)titleNode.textContent=title;
  const subtitleNode=$('#analysisSubtitle');if(subtitleNode)subtitleNode.textContent=subtitle;
  const statusNode=$('#analysisStatus');if(statusNode)statusNode.textContent=status;
}

function setBusy(value){
  state.busy=value;
  const run=$('#runBtn');
  if(run)run.disabled=value;
  document.querySelectorAll<HTMLButtonElement>('.product').forEach(button=>button.disabled=value);
  $('#mascotStage')?.setAttribute('aria-busy',String(value));
}

function openReportEditor(){
  const report=$('#report');
  if(!report||!report.querySelector('.report-hero'))return toast('报告加载完成后才能编辑');
  const key=`${state.category}::${state.month}`;
  const payload={key,category:state.category,month:state.month,html:report.innerHTML,savedAt:new Date().toISOString()};
  localStorage.setItem('geo-report-current',JSON.stringify(payload));
  localStorage.setItem(`geo-report-source:${key}`,report.innerHTML);
  window.open(resolveAppUrl(`/editor?category=${encodeURIComponent(state.category)}&month=${encodeURIComponent(state.month)}`),'_blank','noopener');
}



function reportHeroHTML(data:any={}){
  return buildReportHero({
    category:state.category,
    fallbackSubject:state.category,
    periodText:state.monthLabel||'本期',
    reportDate:formatReportDate(String(data.generated_at||new Date().toISOString()))
  });
}

function sanitizeReportFragment(fragment,data={}){
  const clean=String(fragment||'')
    .replace(/AI：DeepSeek Flash/g,'分析方式：飞书内置大模型辅助分析')
    .replace(/AI: DeepSeek Flash/g,'分析方式：飞书内置大模型辅助分析');
  return stripPpUnits(clean).replace(/<section class="report-hero">[\s\S]*?<\/section>/,reportHeroHTML(data));
}

function loadingView(){
  const phase=analysisPhases[0];
  return reportSkeletonHTML({title:phase.title,subtitle:phase.subtitle,status:phase.status});
}

function errorView(message){
  return `<div class="error-state"><div class="error-card"><div class="error-icon">!</div><h2>报告暂时没有生成</h2><p>${esc(message)}</p><button class="retry-button" id="retryBtn">重新加载</button></div></div>`;
}

function animateNumber(node){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const text=node.textContent.trim();
  const match=text.match(/^(-?\d+(?:\.\d+)?)(%?)$/);
  if(!match)return;
  const target=Number(match[1]),suffix=match[2],decimals=(match[1].split('.')[1]||'').length,start=performance.now();
  function frame(now){const t=Math.min(1,(now-start)/720),eased=1-Math.pow(1-t,3);node.textContent=(target*eased).toFixed(decimals)+suffix;if(t<1)requestAnimationFrame(frame)}
  requestAnimationFrame(frame);
}

function decorateReport(){
  alignBackTop();
  setupNavDock();
  alignNavDock();
  syncNavDock();
  const frame=$('#report');
  frame.querySelectorAll('table').forEach(table=>{
    if(table.closest('.table-wrap'))return;
    const wrap=document.createElement('div');
    wrap.className='table-wrap table-compact table-fixed';
    table.replaceWith(wrap);
    wrap.appendChild(table);
  });
  frame.classList.remove('report-enter');void frame.offsetWidth;frame.classList.add('report-enter');
  const sections=[...frame.querySelectorAll('.report-body>section'),...(document.querySelector('#nextPlanFrame')?[document.querySelector('#nextPlanFrame') as HTMLElement]:[])];
  const revealObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('visible');revealObserver.unobserve(entry.target)}}),{threshold:.08,rootMargin:'0px 0px -8% 0px'});
  sections.forEach(section=>revealObserver.observe(section));sections.slice(0,2).forEach(section=>section.classList.add('visible'));
  frame.querySelectorAll('.kpi strong,.mini strong').forEach(animateNumber);
  frame.querySelectorAll('.bar i').forEach(bar=>{const target=bar.style.width||'0%';bar.style.width='0%';requestAnimationFrame(()=>requestAnimationFrame(()=>bar.style.width=target))});
  frame.querySelectorAll('.source-bar').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const expanded=btn.getAttribute('aria-expanded')==='true';
      btn.setAttribute('aria-expanded',expanded?'false':'true');
      const panel=document.getElementById(btn.getAttribute('aria-controls')||'');
      if(panel)panel.hidden=expanded;
    });
  });
  const navLinks=[...frame.querySelectorAll('.report-nav a')];
  const sectionObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting)navLinks.forEach(link=>link.classList.toggle('active',link.getAttribute('href')===`#${entry.target.id}`))}),{rootMargin:'-20% 0px -68% 0px'});
  sections.forEach(section=>sectionObserver.observe(section));
  if(!frame.querySelector('.report-nav a.active'))frame.querySelector('.report-nav a')?.classList.add('active');
  void decorateMetricTerms();
}

interface ReportPresentOptions{
  cached:boolean;
  mascotText:string;
  monthLabel:string;
  toastText?:string;
  beforeRender?:()=>void;
}

function presentReport(html:string,options:ReportPresentOptions):void{
  if(!$('#report'))return;
  const facts={period_label:options.monthLabel,generated_at:new Date().toISOString()};
  state.monthLabel=options.monthLabel;
  const pt=$('#periodText');if(pt)pt.textContent=options.monthLabel;
  if(options.beforeRender)options.beforeRender();
  completeOperationLog(options.cached);
  $('#report').innerHTML=sanitizeReportFragment(normalizeGeneratedHtml(html),facts);
  $('#printBtn').disabled=false;$('#editReportBtn').disabled=false;
  decorateReport();
  void renderNextPlan();
  void mountMetricCharts();
  setMascotState(options.cached?'cached':'complete',options.mascotText,options.cached?1800:2200);
  toast(options.toastText||(options.cached?'已读取上次 AI 生成报告':`${state.category} AI 报告已生成`));
  setTimeout(()=>$('#activitySheet')?.classList.remove('show'),options.cached?280:650);
  $('#report').scrollIntoView({behavior:'smooth',block:'start'});
}

const introBackfillTried=new Set<string>();

/** 旧缓存缺 03/04 开篇时静默补全；成功后局部插入段落并重跑装饰 */
function ensureSectionIntros(report:GeoAnalyzeReportResponse):void{
  const analysis=report.analysis;
  const hasPanorama=!!(analysis.metricPanoramaIntro&&analysis.metricPanoramaIntro.trim());
  const hasDiagnosis=(analysis.geoDiagnosisIntro||[]).some((para:string)=>para.trim()!=='');
  if(hasPanorama&&hasDiagnosis)return;
  const win=report.facts.window;
  const key=`${report.meta.category}::${win.start}~${win.end}`;
  if(introBackfillTried.has(key))return;
  introBackfillTried.add(key);
  void backfillReportIntros(report.meta.category,report.meta.month,{startDate:win.start,endDate:win.end}).then((intros)=>{
    if(!intros||!intros.metricPanoramaIntro||!(intros.geoDiagnosisIntro||[]).length)return;
    if(!analysis.metricPanoramaIntro)analysis.metricPanoramaIntro=intros.metricPanoramaIntro;
    if(!(analysis.geoDiagnosisIntro||[]).length)analysis.geoDiagnosisIntro=intros.geoDiagnosisIntro;
    injectSectionIntros(analysis);
  });
}

function injectSectionIntros(analysis:GeoAnalysis):void{
  const r3=$('#r3'),r4=$('#r4');
  if(!r3||!r4)return;
  const r3Head=r3.querySelector('.section-title');
  const r4Head=r4.querySelector('.section-title');
  let injected=false;
  if(r3Head&&analysis.metricPanoramaIntro&&!r3.querySelector('.section-intro')){
    r3Head.insertAdjacentHTML('afterend',`<p class="section-intro">${escapeHtml(stripPpUnits(analysis.metricPanoramaIntro))}</p>`);
    injected=true;
  }
  const paras=(analysis.geoDiagnosisIntro||[]).filter((para:string)=>para.trim()!=='');
  if(r4Head&&paras.length&&!r4.querySelector('.section-intro')){
    r4Head.insertAdjacentHTML('afterend',paras.map((para:string)=>`<p class="section-intro">${escapeHtml(stripPpUnits(para))}</p>`).join(''));
    injected=true;
  }
  if(!injected)return;
  decorateReport();
  toast('03/04 章节开篇分析已补全');
}

function monthOfCategory(category:string):string{
  const windows:Record<string,ReportWindow>=state.windows||REPORT_WINDOWS;
  const current:ReportWindow|undefined=windows[category]||REPORT_WINDOWS[category];
  const matched=String(current?.end||'').match(/^(\d{4})-(\d{2})/);
  if(matched)return `${matched[1]}-${matched[2]}`;
  const now=new Date();
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
}

function monthOfDate(date:string):string{
  const matched=String(date).match(/^(\d{4})-(\d{2})/);
  return matched?`${matched[1]}-${matched[2]}`:monthOfCategory(state.category);
}

async function openRangeDialog():Promise<void>{
  if(analyzeRunning||state.busy)return;
  const overlay=$('#rangeOverlay');
  if(!overlay)return;
  try{liveStatus=await fetchGeoStatus()}catch(error){logger.warn('刷新数据库窗口失败',error)}
  const dbStart=String(liveStatus?.windowStart||'');
  const dbEnd=String(liveStatus?.windowEnd||'');
  const fallback=(state.windows||{})[state.category];
  const startInput=$('#rangeStart'),endInput=$('#rangeEnd');
  if(!startInput||!endInput)return;
  startInput.value=dbStart||fallback?.start||'';
  endInput.value=dbEnd||fallback?.end||'';
  document.querySelectorAll('.range-chip').forEach((chip:HTMLElement)=>{chip.classList.toggle('active',chip.dataset.days==='all')});
  const tip=$('#rangeDbTip');
  if(tip)tip.textContent=dbStart
    ?`数据库当前数据覆盖：${dbStart} 至 ${dbEnd}。默认取全部数据窗口，可调整为任意起止日期。`
    :'数据库暂未返回数据窗口，将按当前产品默认范围分析。';
  const errorTip=$('#rangeError');
  if(errorTip)errorTip.hidden=true;
  overlay.hidden=false;
  document.body.classList.add('range-open');
  setTimeout(()=>startInput?.focus(),80);
}

function closeRangeDialog():void{
  const overlay=$('#rangeOverlay');
  if(!overlay||overlay.hidden)return;
  overlay.hidden=true;
  document.body.classList.remove('range-open');
}

function applyQuickRange(days:'all'|number):void{
  const dbStart=String(liveStatus?.windowStart||''),dbEnd=String(liveStatus?.windowEnd||'');
  const startInput=$('#rangeStart'),endInput=$('#rangeEnd');
  if(!dbStart||!dbEnd||!startInput||!endInput)return;
  endInput.value=dbEnd;
  if(days==='all'){
    startInput.value=dbStart;
  }else{
    const endDate=new Date(`${dbEnd}T00:00:00Z`);
    endDate.setUTCDate(endDate.getUTCDate()-(Number(days)-1));
    startInput.value=endDate.toISOString().slice(0,10);
  }
  document.querySelectorAll('.range-chip').forEach((chip:HTMLElement)=>{chip.classList.toggle('active',chip.dataset.days===String(days))});
  const errorTip=$('#rangeError');
  if(errorTip)errorTip.hidden=true;
}

function readEditorDraft():string|null{
  try{
    const key=`${state.category}::${state.month}`;
    const draft=localStorage.getItem(`geo-report-draft:${key}`);
    return draft&&draft.trim()?draft:null;
  }catch(error){logger.warn('读取报告编辑稿失败',error);return null}
}

const ANALYZE_POLL_INTERVAL=3000;
const ANALYZE_POLL_LIMIT=100;
let analyzeRunning=false;
let lastAnalyzeRange:{startDate:string;endDate:string}|null=null;

function delay(ms:number):Promise<void>{
  return new Promise<void>((resolve:()=>void)=>{setTimeout(resolve,ms)});
}

async function startAnalyze(range?:{startDate:string;endDate:string}):Promise<void>{
  if(!$('#report'))return;
  if(!canEditNow()){
    toast('您没有重新分析权限，如需更新报告请联系管理员');
    return;
  }
  if(analyzeRunning||state.busy)return;
  analyzeRunning=true;
  const category=state.category;
  if(!range){
    const currentWin=(state.windows||{})[category];
    if(currentWin)range={startDate:currentWin.start,endDate:currentWin.end};
  }
  const month=range?monthOfDate(range.endDate):monthOfCategory(category);
  let pollRange=range;
  let pollMonth=month;
  if(range){
    state.windows={...(state.windows||{}),[category]:{start:range.startDate,end:range.endDate}};
    state.rangeLabel=`${range.startDate} ~ ${range.endDate}`;
    const pt=$('#periodText');if(pt)pt.textContent=state.rangeLabel;
  }
  syncPhaseWindow();
  setBusy(true);
  setMascotState('analyzing',`正在重新分析${category}`);
  $('#activityTitle').textContent='正在重新分析';
  $('#activitySheet')?.classList.add('show');
  const previousHtml:string=$('#report').innerHTML;
  $('#report').innerHTML=loadingView();
  $('#nextPlanFrame').hidden=true;
  clearOperationLog();
  addOperationLog('开始重新分析',`${category} · ${windowText()}`,'done');
  resetTrace();
  $('#printBtn').disabled=true;
  $('#editReportBtn').disabled=true;
  const timer=startProgress();
  try{
    const draft=readEditorDraft();
    const rangePayload=range?{startDate:range.startDate,endDate:range.endDate}:{};
    const body:GeoAnalyzeRequest=draft
      ?{category,month,force:true,manualHtml:draft,...rangePayload}
      :{category,month,force:true,...rangePayload};
    addOperationLog('提交分析任务','重新查询数据库 → 计算 13 项指标 → AI 分析','running');
    const started=await startGeoAnalyze(body);
    addOperationLog('提交分析任务',started.message||`任务已提交（${month}）`,'done');
    if(started.window){
      pollRange={startDate:started.window.start,endDate:started.window.end};
      pollMonth=monthOfDate(started.window.end);
      state.windows={...(state.windows||{}),[category]:{start:started.window.start,end:started.window.end}};
      state.rangeLabel=`${started.window.start} ~ ${started.window.end}`;
      const pt=$('#periodText');if(pt)pt.textContent=state.rangeLabel;
      syncPhaseWindow();
      addOperationLog('分析范围对齐数据边界',`实际分析窗口 ${started.window.start} ~ ${started.window.end}`,'done');
    }
    if($('#logStatus'))$('#logStatus').textContent='分析中';
    for(let attempt=0;attempt<ANALYZE_POLL_LIMIT;attempt+=1){
      await delay(ANALYZE_POLL_INTERVAL);
      let status:GeoAnalyzeStatusResponse|null=null;
      try{
        status=await fetchGeoAnalyzeStatus(category,pollMonth,pollRange);
      }catch(error){
        logger.warn('重新分析状态查询失败，继续重试',error);
        continue;
      }
      if(!status)continue;
      if(status.taskStatus==='failed'){
        throw new Error(status.error||'重新分析失败，请稍后重试');
      }
      if(status.taskStatus==='idle'&&status.ready){
        addOperationLog('读取分析结果','数据库指标与 AI 分析已完成','done');
        const lookup=await fetchGeoAnalyzeReport(category,pollMonth,pollRange);
        const report=lookup.report;
        if(!report)throw new Error('分析结果读取失败，请稍后重试');
        clearInterval(timer);
        finishProgress();
        presentReport(renderReportHtml(report.facts,report.analysis,report.meta),{
          cached:false,
          mascotText:'重新分析完成啦',
          monthLabel:`${report.facts.window.start} 至 ${report.facts.window.end}`,
          toastText:`${category} 报告已重新生成`,
        });
        ensureSectionIntros(report);
        state.windows={...(state.windows||{}),[category]:{start:report.facts.window.start,end:report.facts.window.end}};
        state.rangeLabel=`${report.facts.window.start} ~ ${report.facts.window.end}`;
        if($('#periodText'))$('#periodText').textContent=state.rangeLabel;
        return;
      }
    }
    throw new Error('分析任务超时，请稍后重试');
  }catch(error){
    clearInterval(timer);
    const message=error instanceof Error?error.message:'重新分析失败，请重试';
    if(!$('#report'))return;
    if(previousHtml.includes('class="report-hero"')){
      $('#report').innerHTML=previousHtml;
      $('#printBtn').disabled=false;
      $('#editReportBtn').disabled=false;
      decorateReport();
    }else{
      $('#report').innerHTML=errorView(message);
      $('#nextPlanFrame').hidden=true;
      $('#retryBtn').addEventListener('click',()=>startAnalyze(lastAnalyzeRange??undefined),{once:true});
    }
    $('#operationLog')?.querySelectorAll('.log-item.running').forEach((row)=>{row.className='log-item error';row.querySelector('.log-state').textContent='!'});
    addOperationLog('重新分析中断',message,'error');
    if($('#logStatus'))$('#logStatus').textContent='需要重试';
    setMascotState('error','我遇到一点问题',2400,'点击重新分析再试一次');
    toast('重新分析失败，请重试');
    setTimeout(()=>$('#activitySheet')?.classList.remove('show'),650);
  }finally{
    analyzeRunning=false;
    setBusy(false);
  }
}

async function runOne(force=false){
  syncPhaseWindow();
  if(state.busy)return;
  await syncDevAdvanced();
  if(!$('#report'))return;
  setBusy(true);
  setMascotState('analyzing',`正在分析${state.category}`);
  $('#activityTitle').textContent='正在分析中';
  $('#activitySheet')?.classList.add('show');
  $('#report').innerHTML=loadingView();
  $('#nextPlanFrame').hidden=true;
  clearOperationLog();
  addOperationLog('开始分析',`${state.category} · ${windowText()}`,'done');
  resetActivityProgress('准备中');
  setAnalysisStatus('正在准备生成报告','正在检查是否有可用的历史报告。','准备中');
  $('#printBtn').disabled=true;
  $('#editReportBtn').disabled=true;
  const periodLabel=state.rangeLabel||state.monthLabel||'本期';
  const renderReport=(html:string,cached:boolean,mascotText:string,monthLabelOverride?:string,toastText?:string)=>{
    presentReport(html,{cached,mascotText,monthLabel:monthLabelOverride||periodLabel,toastText,beforeRender:()=>{setActivityProgress(1,'分析完成')}});
  };
  try{
    if(!force&&devAdvanced.useCache){
      addOperationLog('检查历史报告','查找本产品最近一次固定模板报告','running');
      const early=takeEarlyReport(state.category);
      const fixedLookup=early?await early:await fetchGeoAnalyzeReport(state.category);
      const fixedReport=fixedLookup.report;
      setActivityProgress(0.08,'检查历史报告');
      setAnalysisStatus('正在检查历史报告','正在查找本产品最近一次固定模板报告。','检查中');
      if(fixedLookup.caliberStale){
        setBusy(false);
      if(!canEditNow()){
        $('#report').innerHTML=errorView('报告统计口径已升级，需要可编辑人员重新分析后才能查看最新报告。');
          addOperationLog('检查历史报告','报告口径已升级且您无编辑权限','error');
          return;
        }
        addOperationLog('检查历史报告','报告统计口径已升级，自动重新分析','done');
        await startAnalyze();
        return;
      }
      if(fixedReport){
        addOperationLog('检查历史报告','找到已生成的固定模板报告','done');
        state.windows={...(state.windows||{}),[state.category]:{start:fixedReport.facts.window.start,end:fixedReport.facts.window.end}};
        state.rangeLabel=`${fixedReport.facts.window.start} ~ ${fixedReport.facts.window.end}`;
        renderReport(
          renderReportHtml(fixedReport.facts,fixedReport.analysis,fixedReport.meta),
          true,
          '找到上次生成报告啦',
          `${fixedReport.facts.window.start} 至 ${fixedReport.facts.window.end}`,
          '已读取上次生成的固定模板报告'
        );
        ensureSectionIntros(fixedReport);
        if($('#periodText'))$('#periodText').textContent=state.rangeLabel;
        return;
      }
      addOperationLog('检查历史报告','查找本产品最近一次 AI 生成报告','running');
      const latest=await fetchLatestGenerated(state.category);
      setActivityProgress(0.12,'检查历史报告');
      if(latest){
        addOperationLog('检查历史报告','找到最近的 AI 生成报告','done');
        state.windows={...(state.windows||{}),[state.category]:{start:latest.meta.windowStart,end:latest.meta.windowEnd}};
        state.rangeLabel=`${latest.meta.windowStart} ~ ${latest.meta.windowEnd}`;
        renderReport(latest.html,true,'找到上次 AI 生成报告啦');
        if($('#periodText'))$('#periodText').textContent=state.rangeLabel;
        return;
    }
    if(!canEditNow()){
      setBusy(false);
      $('#report').innerHTML=errorView('当前产品还没有已生成的报告，且您没有生成报告的权限；如需查看最新报告，请联系管理员运行分析。');
      addOperationLog('检查历史报告','暂无报告缓存且无生成权限','error');
      if($('#logStatus'))$('#logStatus').textContent='暂无报告';
      setTimeout(()=>$('#activitySheet')?.classList.remove('show'),400);
      setMascotState('idle','暂无历史报告',2200,'请联系管理员生成');
      return;
    }
    addOperationLog('检查历史报告','暂无 AI 生成报告，开始实时分析','done');
  }
    const win=REPORT_WINDOWS[state.category];
    addOperationLog('读取实时指标',`${state.category} · ${windowText()}`,'running');
    const brief:GeoReportBrief|null=await fetchGeoBrief(state.category,win?.start||'',win?.end||'');
    if(!brief)throw new Error('实时指标读取失败，请稍后重试');
    addOperationLog('读取实时指标',`窗口 ${brief.window.start} ~ ${brief.window.end}`,'done');
    setActivityProgress(0.2,'读取实时指标');
    setAnalysisStatus('正在读取实时指标',`窗口 ${brief.window.start} ~ ${brief.window.end}`,'读取中');
    addOperationLog('AI 生成报告','豆包模型基于实时指标撰写报告','running');
    if($('#logStatus'))$('#logStatus').textContent='AI 生成中';
    setActivityProgress(0.2,'AI 生成中 · 已出 0/9 章');
    setAnalysisStatus('AI 正在生成报告','豆包模型基于实时指标撰写报告。','AI 生成中');
    const stats=computeBriefStats(brief);
    const promptOverride=await fetchPromptOverride();
    const prompt=promptOverride?renderReportPrompt(promptOverride,brief,stats):buildReportPrompt(brief,stats);
    let chapters=0;
    const html=await askFeishuAI(prompt,(partial)=>{
      $('#report').innerHTML=sanitizeReportFragment(normalizeGeneratedHtml(partial),{period_label:periodLabel});
      const count=(partial.match(/<section id="r\d"/g)||[]).length;
      if(count>chapters){
        chapters=count;
        setActivityProgress(0.2+(count/AI_REPORT_SECTIONS)*0.7,`AI 生成中 · 已出 ${count}/${AI_REPORT_SECTIONS} 章`);
        setAnalysisStatus('AI 正在生成报告',`已生成 ${count}/${AI_REPORT_SECTIONS} 章`,'AI 生成中');
      }
    });
    if(!html||html.replace(/<[^>]+>/g,'').trim().length<200)throw new Error('AI 未返回有效报告内容，请重试');
    setActivityProgress(0.94,'报告已生成');
    addOperationLog('AI 生成报告',`报告已生成（约 ${Math.round(html.length/1000)}K 字符）`,'done');
    addOperationLog('保存报告','写入数据库以便下次直接读取','running');
    const saved=await saveGeneratedReport({productName:state.category,windowStart:brief.window.start,windowEnd:brief.window.end,html,model:'doubao'});
    addOperationLog('保存报告',saved?'报告已保存':'保存失败，本次仍可查看','done');
    setActivityProgress(1,'完成');
    state.windows={...(state.windows||{}),[state.category]:{start:brief.window.start,end:brief.window.end}};
    state.rangeLabel=`${brief.window.start} ~ ${brief.window.end}`;
    renderReport(html,false,'报告分析完成啦');
  }catch(error){
    $('#report').innerHTML=errorView(error instanceof Error?error.message:'生成失败，请重试');$('#retryBtn').addEventListener('click',()=>runOne(false),{once:true});
    $('#operationLog')?.querySelectorAll('.log-item.running').forEach(row=>{row.className='log-item error';row.querySelector('.log-state').textContent='!'});
    addOperationLog('分析中断','AI 没有返回结果，可以点击重新加载。','error');
    if($('#logStatus'))$('#logStatus').textContent='需要重试';
    setMascotState('error','我遇到一点问题',2400,'点击重试就好');toast('生成失败，请重试');
  }finally{setBusy(false)}
}

function normalizeGeneratedHtml(html:string){
  let text=String(html||'').replace(/^```(?:html)?\s*/,'').replace(/```\s*$/,'').trim();
  if(!text.includes('class="report-body"')){
    text=`<div class="report-body">${text}</div>`;
  }
  if(!text.includes('class="report-nav"')){
    text=text.replace('<div class="report-body">',`${REPORT_NAV}<div class="report-body">`);
  }
  return text;
}

const REPORT_NAV='<nav class="report-nav"><a href="#r1">01 执行摘要</a><a href="#r2">02 品牌速览</a><a href="#r3">03 指标全景</a><a href="#r4">04 GEO 现状诊断</a><a href="#r5">05 核心问题点</a><a href="#r6">06 竞品分析</a><a href="#r7">07 未来优化方向</a><a href="#r8">08 风险点控制</a><a href="#r9">09 附录</a><a href="#nextPlanFrame">下一步计划</a></nav>';

function ratio(numerator:number,denominator:number){
  return denominator>0?`${((numerator/denominator)*100).toFixed(1)}%`:'--';
}

function sparklineHTML(points:GeoTrendPoint[],label:string,value:(p:GeoTrendPoint)=>number){
  if(points.length<2)return '<p class="live-empty">暂无趋势数据</p>';
  const w=560,h=96,pad=8;
  const max=Math.max(...points.map(value),1);
  const step=(w-pad*2)/(points.length-1);
  const coords=points.map((p,i)=>`${(pad+i*step).toFixed(1)},${(h-pad-(value(p)/max)*(h-pad*2)).toFixed(1)}`).join(' ');
  return `<svg class="live-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${esc(label)}"><polyline points="${coords}"/></svg><div class="live-spark-x"><span>${esc(points[0].statDate)}</span><span>${esc(points[points.length-1].statDate)}</span></div>`;
}

function attitudeChartHTML(overview:GeoOverview){
  const att=overview.attitude;
  const attTotal=Math.max(att.evaluable,1);
  const attRows:[string,number,string][]=[
    ['正面',att.positive,'pos'],['中性',att.neutral,'neu'],['混合',att.mixed,'mix'],['负面',att.negative,'neg'],
  ];
  return `<div class="live-att">
    ${attRows.map(([label,count,cls])=>`<div class="live-att-row"><span>${esc(label)} ${att.evaluable>0?((count/attTotal)*100).toFixed(1):'--'}%</span><span class="live-att-bar"><i class="${cls}" style="width:${Math.round((count/attTotal)*100)}%"></i></span><b>${count} 次</b></div>`).join('')}
    <p class="live-note">可评估回答 ${att.evaluable} 条</p>
  </div>`;
}

async function mountMetricCharts(){
  const section=$('#report')?.querySelector('#r3');
  if(!section)return;
  const category=state.category;
  const attitudeBlock=section.querySelector('#attitudeBlock') as HTMLElement|null;
  const trendGrid=section.querySelector('#trendGrid') as HTMLElement|null;
  const grid:HTMLElement=trendGrid??document.createElement('div');
  if(!trendGrid){
    grid.className='live-grid';
    grid.innerHTML='<div class="live-block"><h3>每日提及趋势</h3><p class="live-empty">正在读取趋势数据…</p></div><div class="live-block"><h3>每日推荐趋势</h3><p class="live-empty">正在读取趋势数据…</p></div><div class="live-block"><h3>态度分布</h3><p class="live-empty">正在读取态度数据…</p></div>';
    const head=section.querySelector('.section-title');
    if(head)section.insertBefore(grid,head.nextSibling);
    else section.insertBefore(grid,section.firstChild);
  }
  const fillAttitude=(html:string):void=>{
    if(attitudeBlock)attitudeBlock.innerHTML=`<h3>态度分布</h3>${html}`;
  };
  const unavailable='<p class="live-empty">图表数据暂时不可用</p>';
  const w=state.windows[category];
  if(!w){grid.innerHTML=`<div class="live-block">${unavailable}</div>`;fillAttitude(unavailable);return;}
  try{
    const [trend,overview]=await Promise.all([
      fetchGeoTrend(category,w.start,w.end),
      fetchGeoOverview(category,w.start,w.end),
    ]);
    if(category!==state.category||!grid.isConnected)return;
    if(!overview){grid.innerHTML=`<div class="live-block">${unavailable}</div>`;fillAttitude(unavailable);alignBackTop();return;}
    const mentionBlock=`<div class="live-block"><h3>每日提及趋势</h3>${sparklineHTML(trend,'每日提及趋势',(p:GeoTrendPoint)=>p.mentionCount)}</div><div class="live-block"><h3>每日推荐趋势</h3>${sparklineHTML(trend,'每日推荐趋势',(p:GeoTrendPoint)=>p.recommendCount)}</div>`;
    if(attitudeBlock){
      grid.innerHTML=mentionBlock;
      attitudeBlock.innerHTML=`<h3>态度分布</h3>${attitudeChartHTML(overview)}`;
    }else{
      grid.innerHTML=`${mentionBlock}<div class="live-block"><h3>态度分布</h3>${attitudeChartHTML(overview)}</div>`;
    }
    alignBackTop();
  }catch(error){
    logger.warn('03 指标全景图表读取失败',String(error));
    if(grid.isConnected)grid.innerHTML=`<div class="live-block">${unavailable}</div>`;
    if(grid.isConnected)fillAttitude(unavailable);
  }
}

function alignBackTop(){
  // 贴在报告卡片右边缘内侧，始终与报告同列
  const tools=$('#floatTools'),frame=$('#report');
  if(!tools||!frame)return;
  const rect=frame.getBoundingClientRect();
  if(!rect.width)return;
  const w=tools.offsetWidth||42;
  const left=Math.min(Math.max(8,Math.round(rect.right-w-2)),innerWidth-w-8);
  tools.style.left=`${left}px`;
  tools.style.right='auto';
  syncToolVisibility();
  syncNavDock();
}

function handleScroll(){
  const y=scrollY;
  $('#topbar').classList.toggle('compact',y>44);
  syncToolVisibility();
  syncNavDock();
  const max=document.documentElement.scrollHeight-innerHeight;
  $('#scrollProgress').style.transform=`scaleX(${max>0?Math.min(1,y/max):0})`;
}

function syncToolVisibility(){
  const tools=$('#floatTools');
  if(!tools)return;
  const hasReport=!!document.querySelector('#report .report-body');
  const show=!hasReport||scrollY>innerHeight*0.9;
  tools.classList.toggle('is-hidden',!show);
}

function alignNavDock(){/* 回退：导航随顶栏 flex 布局，无需居中计算 */}

let dockActiveHref='';
function setupNavDock(){
  const nav=document.querySelector('#report .report-nav');
  const dock=$('#navDock');
  if(!nav||!dock)return;
  dock.innerHTML=nav.outerHTML;
  dock.querySelectorAll('a').forEach(a=>a.classList.remove('active'));
  dockActiveHref='';
  if(!dock.dataset.bound){
    dock.dataset.bound='1';
    dock.addEventListener('click',event=>{
      const link=event.target.closest('a[href^="#"]');
      if(!link)return;
      event.preventDefault();
      const target=document.querySelector(link.getAttribute('href'));
      if(target)target.scrollIntoView({behavior:'smooth',block:'start'});
    });
  }
}

function syncNavDock(){
  const nav=document.querySelector('#report .report-nav');
  const dock=$('#navDock');
  if(!nav||!dock||!dock.innerHTML)return;
  const topbar=$('#topbar');
  const top=topbar?topbar.getBoundingClientRect().bottom:0;
  const rect=nav.getBoundingClientRect();
  const show=rect.bottom<top+4;
  alignNavDock();
  dock.classList.toggle('is-shown',show);
  if(!show)return;
  const active=nav.querySelector('a.active');
  dock.querySelectorAll('a').forEach(a=>{
    a.classList.toggle('active',!!active&&a.getAttribute('href')===active.getAttribute('href'));
  });
  const href=active?String(active.getAttribute('href')||''):'';
  if(!href||href===dockActiveHref)return;
  dockActiveHref=href;
  const link=dock.querySelector(`a[href="${href}"]`);
  if(!link||dock.scrollWidth<=dock.clientWidth+4)return;
  const dockRect=dock.getBoundingClientRect(),linkRect=link.getBoundingClientRect();
  const target=linkRect.left-dockRect.left+dock.scrollLeft-(dock.clientWidth-linkRect.width)/2;
  dock.scrollTo({left:Math.max(0,target),behavior:'smooth'});
}

let dashboardChunkRequested=false;
function prefetchDashboardChunk(){
  if(dashboardChunkRequested)return;
  dashboardChunkRequested=true;
  import('@client/src/pages/dashboard/DashboardPage').catch(()=>{dashboardChunkRequested=false});
}

let earlyReport:{category:string;promise:ReturnType<typeof fetchGeoAnalyzeReport>;at:number}|null=null;
function primeReport(category:string){
  const promise=fetchGeoAnalyzeReport(category);
  promise.catch(()=>{});
  earlyReport={category,promise,at:Date.now()};
}
function takeEarlyReport(category:string){
  const pending=earlyReport;
  earlyReport=null;
  if(!pending||pending.category!==category)return null;
  return Date.now()-pending.at<20000?pending.promise:null;
}

async function init(){
  resetTrace();
  setMascotState('reading','正在连接数据');
  let visible:string[]=CATEGORIES;
  const productsPromise=fetchGeoProducts();
  productsPromise.catch(()=>{});
  const [access]=await Promise.all([
    fetchReportAccess().catch(()=>null),
    syncDevAdvanced(),
  ]);
  if(!$('#report'))return;
  if(!access){
    showNoAccessView('权限校验服务暂时不可用，请刷新重试；若持续出现请联系管理员。');
    return;
  }
  visible=(access.categories||[]).filter((c)=>CATEGORIES.includes(c));
  state.editableCategories=(access.editableCategories||[]).filter((c)=>CATEGORIES.includes(c));
  state.categories=applySavedOrder(visible);
  const wanted=(new URLSearchParams(location.search).get('cat')||'').trim();
  let picked=state.categories.includes(wanted)?wanted:'';
  if(!picked){
    try{
      const last=localStorage.getItem(LAST_KEY)||'';
      if(state.categories.includes(last))picked=last;
    }catch(error){}
  }
  state.category=picked||state.categories[0];
  if(!state.categories.length){showNoAccessView('当前账号未开通任何产品组的查看权限，请联系权限管理员在「人员授权」入口开通。');return}
  if(devAdvanced.autoRun&&devAdvanced.useCache)primeReport(state.category);
  const products=await productsPromise;
  if(!$('#report'))return;
  applyEditButtons();
  products.forEach((p)=>{if(CATEGORIES.includes(p.name)&&p.dataStart&&p.dataEnd)state.windows[p.name]={start:p.dataStart,end:p.dataEnd}});
  const meta={categories:visible,month:'last30',month_label:'最近 30 天',range_label:RANGE_LABEL,windows:state.windows};
  state.month=meta.month;state.monthLabel=meta.month_label||meta.month;state.rangeLabel=meta.range_label||'';state.windows=meta.windows||{};const _eb=$('#reportEyebrow');if(_eb)_eb.textContent='GEO INSIGHT REPORT';
const _pt=$('#periodText');if(_pt)_pt.textContent=state.rangeLabel?`${state.monthLabel} · ${state.rangeLabel}`:state.monthLabel;
  applyEditButtons();
  $('#briefTitle').textContent=state.category;
  void fetchDevAccess().then((allowed) => {
    if (allowed) $('#connectionCard')?.removeAttribute('hidden');
  });
  void loadConnectionSettings();
  renderProducts();
  if(devAdvanced.autoRun){runOne(false)}else{showIdleView()}
}


/* ===== 指标数据字典 ===== */
const dictState={loaded:false,url:''};
function dictFrameUrl():string{
  const windows:Record<string,ReportWindow>=state.windows||REPORT_WINDOWS;
  const current=windows[state.category]||REPORT_WINDOWS[state.category];
  const month=String(current?.end||'').slice(0,7)||monthOfCategory(state.category);
  const query=new URLSearchParams({embed:'1',category:state.category,month});
  return `${BASE}/metrics?${query.toString()}`;
}
function openDict(query=''){
  const overlay=$('#dictOverlay'),frame=$('#dictFrame');
  if(!overlay)return;
  const url=dictFrameUrl();
  const link=$('#dictOpenTab');
  if(link)link.setAttribute('href',url);
  if(frame&&(!dictState.loaded||dictState.url!==url)){
    frame.src=url;dictState.loaded=true;dictState.url=url;
    if(query)frame.addEventListener('load',()=>dictSearch(query),{once:true});
  }else if(query&&frame){
    dictSearch(query);
  }
  overlay.hidden=false;document.body.classList.add('dict-open');
  setMascotState('dictionary','一起查查指标吧',1500);
  setTimeout(()=>$('#dictClose')?.focus(),60);
}
function dictSearch(query){
  const frame=$('#dictFrame');
  try{frame.contentWindow.postMessage({type:'dict-search',q:query},'*')}catch(error){}
}
function closeDict(){
  const overlay=$('#dictOverlay');
  if(!overlay||overlay.hidden)return;
  overlay.hidden=true;document.body.classList.remove('dict-open');
  if(!state.busy)setMascotState('idle','指标口径都在这里');
  $('#sidebarDictEntry')?.focus();
}

/* ===== 指标名词条：悬浮卡片（数据来自 GET /api/metrics） ===== */
const metricState={items:new Map<string,MetricDicItem>(),key:'',loading:null as Promise<Map<string,MetricDicItem>>|null,hideTimer:0 as any,current:null};
let metricDecorateSeq=0;

type MetricMatcher={lookup:Map<string,string>;pattern:RegExp};

function currentMetricWindow():ReportWindow{
  const windows:Record<string,ReportWindow>=state.windows||REPORT_WINDOWS;
  return windows[state.category]||REPORT_WINDOWS[state.category];
}

function metricQueryKey():string{
  const current=currentMetricWindow();
  return `${state.category}|${current?.start||''}|${current?.end||''}`;
}

function loadMetrics():Promise<Map<string,MetricDicItem>>{
  const key=metricQueryKey();
  if(metricState.key===key)return metricState.loading||Promise.resolve(metricState.items);
  const current=currentMetricWindow();
  const pending:Promise<Map<string,MetricDicItem>>=fetchMetricDictionary(state.category,current?.start||'',current?.end||'')
    .then((data:MetricDictionaryResponse)=>{
      const items=new Map<string,MetricDicItem>();
      ((data&&data.groups)||[]).forEach((group:MetricDicGroup)=>{
        ((group&&group.metrics)||[]).forEach((item:MetricDicItem)=>{
          if(item&&item.metric_code)items.set(item.metric_code,item);
        });
      });
      return items;
    })
    .catch(():Map<string,MetricDicItem>=>new Map<string,MetricDicItem>());
  metricState.key=key;metricState.loading=pending;
  pending.then((items:Map<string,MetricDicItem>)=>{
    if(metricState.key!==key)return;
    metricState.items=items;metricState.loading=null;
  });
  return pending;
}

function metricCardHTML(m:MetricDicItem):string{
  return `<p class="mp-plain">${esc(m.definition)}</p>`;
}

const REGEXP_SPECIAL_CHARS=['\\','^','$','.','*','+','?','(',')','[',']','{','}','|'];
function escapeRegExp(text:string):string{
  return REGEXP_SPECIAL_CHARS.reduce((acc:string,char:string)=>acc.split(char).join(`\\${char}`),text);
}

function buildMetricMatcher(items:Map<string,MetricDicItem>):MetricMatcher|null{
  const lookup=new Map<string,string>();
  items.forEach((item:MetricDicItem)=>{
    const words:string[]=[item.metric_name,...(item.aliases||[])];
    words.forEach((word:string)=>{
      const term=String(word||'').trim();
      if(!term||lookup.has(term))return;
      lookup.set(term,item.metric_code);
    });
  });
  const terms=[...lookup.keys()].sort((a:string,b:string)=>b.length-a.length);
  if(!terms.length)return null;
  return {lookup,pattern:new RegExp(terms.map(escapeRegExp).join('|'),'g')};
}

function unwrapMetricTerms(root:HTMLElement):void{
  root.querySelectorAll('.metric-term').forEach((node:Element)=>{
    const parent=node.parentNode;
    if(!parent)return;
    while(node.firstChild)parent.insertBefore(node.firstChild,node);
    parent.removeChild(node);
  });
}

function markMetricTerms(node:Text,matcher:MetricMatcher):void{
  const text=node.nodeValue||'';
  matcher.pattern.lastIndex=0;
  if(!matcher.pattern.test(text))return;
  matcher.pattern.lastIndex=0;
  const fragment=document.createDocumentFragment();
  let cursor=0;
  let match=matcher.pattern.exec(text);
  while(match){
    const code=matcher.lookup.get(match[0]);
    const index=match.index;
    if(code){
      if(index>cursor)fragment.appendChild(document.createTextNode(text.slice(cursor,index)));
      const span=document.createElement('span');
      span.className='metric-term';
      span.tabIndex=0;
      span.dataset.metric=code;
      span.setAttribute('aria-label','查看指标说明');
      span.textContent=match[0];
      fragment.appendChild(span);
      cursor=index+match[0].length;
    }
    match=matcher.pattern.exec(text);
  }
  if(!cursor)return;
  if(cursor<text.length)fragment.appendChild(document.createTextNode(text.slice(cursor)));
  node.parentNode?.replaceChild(fragment,node);
}

async function decorateMetricTerms():Promise<void>{
  const report=$('#report');
  if(!report)return;
  const seq=++metricDecorateSeq;
  hideMetric();
  unwrapMetricTerms(report);
  const items=await loadMetrics();
  if(seq!==metricDecorateSeq||!items.size)return;
  const matcher=buildMetricMatcher(items);
  if(!matcher)return;
  const nodes:Text[]=[];
  const walker=document.createTreeWalker(report,NodeFilter.SHOW_TEXT,{
    acceptNode(node:Node):number{
      const parent=(node as Text).parentElement;
      if(!parent||!node.nodeValue||!node.nodeValue.trim())return NodeFilter.FILTER_REJECT;
      if(parent.closest('script,style,a,.metric-term'))return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  while(walker.nextNode())nodes.push(walker.currentNode as Text);
  nodes.forEach((node:Text)=>markMetricTerms(node,matcher));
}
function positionMetric(term){
  const pop=$('#metricPopover');if(!pop)return;
  const rect=term.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight;
  const gutter=innerWidth<=520?8:12;
  const maxLeft=Math.max(gutter,innerWidth-w-gutter);
  const left=Math.min(Math.max(gutter,rect.left+rect.width/2-w/2),maxLeft);
  let top=rect.top-h-10;
  if(top<gutter)top=rect.bottom+10;
  if(top+h>innerHeight-gutter)top=Math.max(gutter,innerHeight-h-gutter);
  pop.style.left=`${left}px`;pop.style.top=`${top}px`;
}
async function showMetric(term){
  const code=term?.dataset?.metric;if(!code)return;
  const items=await loadMetrics();const m=items.get(code);if(!m)return;
  const pop=$('#metricPopover');if(!pop)return;
  clearTimeout(metricState.hideTimer);
  pop.innerHTML=metricCardHTML(m);
  pop.classList.add('show');pop.setAttribute('aria-hidden','false');
  positionMetric(term);metricState.current=term;
}
function hideMetric(delay=0){
  clearTimeout(metricState.hideTimer);
  const run=()=>{const pop=$('#metricPopover');if(!pop)return;pop.classList.remove('show');pop.setAttribute('aria-hidden','true');metricState.current=null};
  if(delay)metricState.hideTimer=setTimeout(run,delay);else run();
}
export function mountGeoApp():()=>void{
  const disposers:Array<()=>void>=[];
  const bindWindow=(type:string,handler:(event:any)=>void,options?:AddEventListenerOptions)=>{
    window.addEventListener(type,handler,options);
    disposers.push(()=>window.removeEventListener(type,handler,options));
  };
  const bindDocument=(type:string,handler:(event:any)=>void)=>{
    document.addEventListener(type,handler);
    disposers.push(()=>document.removeEventListener(type,handler));
  };

  $('#runBtn').addEventListener('click',()=>{tapFeedback();void openRangeDialog()});
  $('#printBtn').addEventListener('click',()=>{setMascotState('printing','正在准备导出报告',900);setTimeout(()=>print(),320)});
  $('#editReportBtn')?.addEventListener('click',openReportEditor);
  const reportGroupToggle=$('#reportGroupToggle');
  reportGroupToggle?.addEventListener('click',()=>{
    const expanded=reportGroupToggle.getAttribute('aria-expanded')!=='false';
    reportGroupToggle.setAttribute('aria-expanded',String(!expanded));
    $('#productList')?.classList.toggle('collapsed',expanded);
  });
  bindWindow('resize',()=>requestAnimationFrame(alignBackTop));
  $('#backTop').addEventListener('click',()=>scrollTo({top:0,behavior:'smooth'}));
  $('#mascotStage')?.addEventListener('click',toggleMascotChat);
  $('#mascotStage')?.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleMascotChat()}});
  $('#mascotChatClose')?.addEventListener('click',closeMascotChat);
  $('#mascotAskAgain')?.addEventListener('click',backToMascotAsk);
  $('#mascotChatForm')?.addEventListener('submit',event=>{event.preventDefault();askMascot()});
  $('#mascotChatInput')?.addEventListener('input',resizeMascotInput);
  $('#mascotChatInput')?.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();askMascot()}
  });

  bindDocument('pointerdown',event=>{
    if(mascotChatState.open&&!$('#mascotPanel')?.contains(event.target))closeMascotChat();
  });
  bindDocument('visibilitychange',()=>{
    if(document.hidden)clearTimeout(mascotState.idleTimer);
    else if(!state.busy&&$('#mascotStage')?.dataset.state==='idle')scheduleMascotIdle(2200);
  });


  bindWindow('scroll',handleScroll,{passive:true});bindWindow('resize',()=>{handleScroll();alignBackTop();alignNavDock()},{passive:true});handleScroll();

  $('#sidebarDictEntry')?.addEventListener('click',()=>{tapFeedback();openDict()});
  const dashboardEntry=$('.module-list a.module-entry');
  if(dashboardEntry){
    const prefetch=()=>{prefetchDashboardChunk()};
    dashboardEntry.addEventListener('pointerenter',prefetch);
    dashboardEntry.addEventListener('focus',prefetch);
    dashboardEntry.addEventListener('touchstart',prefetch,{passive:true});
  }
  $('#dictClose')?.addEventListener('click',closeDict);
  $('#dictOverlay')?.addEventListener('click',event=>{if(event.target.id==='dictOverlay')closeDict()});
  $('#rangeForm')?.addEventListener('submit',event=>{
    event.preventDefault();
    const startInput=$('#rangeStart'),endInput=$('#rangeEnd'),errorTip=$('#rangeError');
    if(!startInput||!endInput)return;
    const start=String(startInput.value||'').trim(),end=String(endInput.value||'').trim();
    const showRangeError=(message:string)=>{if(errorTip){errorTip.textContent=message;errorTip.hidden=false}toast(message)};
    if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end))
      return showRangeError('请输入 YYYY-MM-DD 格式的开始与结束日期');
    if(start>end)return showRangeError('开始日期不能晚于结束日期');
    lastAnalyzeRange={startDate:start,endDate:end};
    closeRangeDialog();
    void startAnalyze({startDate:start,endDate:end});
  });
  document.querySelectorAll('.range-chip').forEach((chip:HTMLElement)=>{
    chip.addEventListener('click',()=>{applyQuickRange(chip.dataset.days==='all'?'all':Number(chip.dataset.days))});
  });
  ['#rangeStart','#rangeEnd'].forEach((selector:string)=>{
    $(selector)?.addEventListener('input',()=>{document.querySelectorAll('.range-chip.active').forEach((chip:HTMLElement)=>{chip.classList.remove('active')})});
  });
  $('#rangeClose')?.addEventListener('click',closeRangeDialog);
  $('#rangeCancel')?.addEventListener('click',closeRangeDialog);
  $('#rangeOverlay')?.addEventListener('click',event=>{if(event.target.id==='rangeOverlay')closeRangeDialog()});
  bindWindow('keydown',event=>{if(event.key==='Escape'){closeDict();closeRangeDialog();closeMascotChat()}});
  if(new URLSearchParams(location.search).get('dict')==='1')setTimeout(openDict,400);

  bindDocument('mouseover',event=>{
    const term=event.target.closest?.('.metric-term');
    if(term)showMetric(term);
  });
  bindDocument('mouseout',event=>{
    const term=event.target.closest?.('.metric-term');
    if(term&&!term.contains(event.relatedTarget))hideMetric(160);
  });
  bindDocument('focusin',event=>{
    const term=event.target.closest?.('.metric-term');
    if(term)showMetric(term);
  });
  bindDocument('focusout',event=>{
    if(event.target.closest?.('.metric-term'))hideMetric(120);
  });
  $('#metricPopover')?.addEventListener('mouseenter',()=>clearTimeout(metricState.hideTimer));
  $('#metricPopover')?.addEventListener('mouseleave',()=>hideMetric(80));
  bindWindow('scroll',()=>{if(metricState.current)positionMetric(metricState.current)},{passive:true});

  init();

  /* 调试用：?term=品牌提及率 可直接展示该指标的悬浮卡片 */
  const probeTerm=new URLSearchParams(location.search).get('term');
  if(probeTerm)setTimeout(()=>{
    const terms=[...document.querySelectorAll<HTMLElement>('.metric-term')];
    const node=terms.find(el=>el.dataset.metric===probeTerm)||terms.find(el=>(el.textContent||'').trim()===probeTerm);
    if(node){node.scrollIntoView({block:'center'});showMetric(node)}
  },1500);
  /* 调试用：?backtop=1 滚到 1.2 屏并显示按钮，便于验收 */
  if(new URLSearchParams(location.search).get('backtop')==='1'){
    setTimeout(()=>{
      scrollTo(0,innerHeight*1.05);
      handleScroll();alignBackTop();
    },1800);
  }
  /* 调试用：?nav=1 强制显示顶部章节导航，便于校对居中 */
  if(new URLSearchParams(location.search).get('nav')==='1'){
    let tries=0;
    const timer=setInterval(()=>{
      tries+=1;
      const dock=$('#navDock');
      if(dock&&dock.innerHTML.trim()){
        alignNavDock();dock.classList.add('is-shown');window.dispatchEvent(new Event('scroll'));
      }
      if(tries>20)clearInterval(timer);
    },400);
  }
  /* 调试用：?chat=1 自动展开洞察助手对话框，便于视觉验收 */
  if(new URLSearchParams(location.search).get('chat')==='1')setTimeout(openMascotChat,1800);

  return ()=>{disposers.forEach(fn=>fn());disposers.length=0};
}

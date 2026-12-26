// ---- plugin:geo_insight_mascot_qa_1 ----
// ============================================================
// 插件 geo_insight_mascot_qa_1 (GEO洞察小助手智能问答) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export type GeoInsightMascotQaOneInput = {
  /** 调用方拼接好的完整提示词，包含角色设定、产品名、报告要点上下文与用户问题 */
  prompt: string;
};

/**
 * const input: GeoInsightMascotQaOneInput = { prompt };
 * capabilityClient.load('geo_insight_mascot_qa_1').callStream<GeoInsightMascotQaOneOutput>('textGenerate', input)
 * 每个 chunk 就是下面这个扁平对象，字段名与 GeoInsightMascotQaOneOutput 一致，外面没有 data / choices / message 包装：
 *   {"content":"示例文本","response":"示例文本"}
 * 返回值可能是 AsyncIterable<chunk>，也可能是 { output: AsyncIterable<chunk> }，取流前先归一化。
 * 逐段累加：
 *   for await (const chunk of stream) { result += chunk.content ?? ''; }
 */
export type GeoInsightMascotQaOneOutput = {
  content: string;
  response?: string;
};
// ---- end:geo_insight_mascot_qa_1 ----

// ---- plugin:geo_report_diagnostic_analysis_1 ----
// ============================================================
// 插件 geo_report_diagnostic_analysis_1 (GEO 报告诊断分析) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export type GeoReportDiagnosticAnalysisOneInput = {
  /** 产品的 GEO 监测指标 facts JSON 文本（含 13 项指标值、竞品对比表、平台回答分布、态度分布、未覆盖机会清单、监测问题样例、产品资料） */
  text: string;
};

/**
 * const input: GeoReportDiagnosticAnalysisOneInput = { text };
 * capabilityClient.load('geo_report_diagnostic_analysis_1').call<GeoReportDiagnosticAnalysisOneOutput>('textToJson', input)
 * 直接返回此类型，无 .data 包装，直接解构使用：
 * const { metricPanoramaIntro, geoDiagnosisIntro, coreJudgments, ... } = result;
 * 返回值形如：
 *   {"metricPanoramaIntro":"示例文本","geoDiagnosisIntro":[],"coreJudgments":[],"issues":[],"sourceMatrix":[],"aiAnswerAssessment":[]}
 */
export type GeoReportDiagnosticAnalysisOneOutput = {
  /** 03指标全景开篇分析：一个完整自然段（约180-260字），放在03章节标题与指标卡片之间，回答"把这些指标放在一起，我们当前整体处于什么状态"。只选3-5个最有解释力的真实指标数值（品牌在AI回答中是否容易被看见、覆盖了多少问题与平台；被提到之后明确推荐与推荐位置表现如何；与同组竞品最值得关注的差距或优势是什么），每个数字说明其含义；结尾用一句自然的总结指出阅读下方指标时最该关注什么。禁止逐项复述全部指标，禁止重复执行摘要内容；领先、落后、表现均衡等不同情况必须按本期数据分别判断，禁止把"有可见度但缺推荐"写成固定结论模板；不用"数据依据/业务影响/建议动作"等机械标签，像熟悉业务的人给同事讲数据；引用数字必须逐字来自输入facts；不把提及率与推荐率称为转化漏斗；只使用当前产品当前周期的数据 */
  metricPanoramaIntro: string;
  /** 04 GEO现状诊断开篇分析：恰好2个自然段（合计约250-350字），放在04标题与4.1信源矩阵之间，回答"这些表现可能与什么有关，应从哪里着手核查和改善"，自然衔接4.1信源矩阵与4.2回答评估，禁止逐行复述两张表。第一段：结合原始回答、未覆盖问题与竞品表现，说明AI通常在哪些问题中提到或推荐我们、哪些场景仍然缺席或更倾向推荐竞品、当前最值得核查的内容短板，须引用真实指标数字。第二段：结合AI回答实际引用的URL与域名统计（输入的sourceDistribution），说明AI主要从哪些网站获取信息、这些来源能否帮助用户理解产品做出比较、后续应优先核对或补充哪类内容。引用来源只能用sourceDistribution域名统计数字，禁止使用四大AI平台回答数量；原因无证据时写"可能与…有关"，不写成已确认根因；引用集中或分散不能证明权威性高低；缺资料时基于已有数据说明核查方向，不编造诊断；不提已排除的旧指标，不写空泛行业背景与套话 */
  geoDiagnosisIntro: unknown[];
  /** 核心判断列表，3-5个元素。四个字段连起来是一个约80-150字的自然段，用业务负责人给同事讲结论的语气，只选最能支撑结论的2-3个数字并说明含义。items schema: {conclusion: string(一句话结论，20-40字，直接说清现状), dataBasis: string(自然句子引用输入中2-3个关键数字并说明含义，禁止罗列全部指标，禁止出现"数据依据"字样), businessImpact: string(自然句子说明问题在哪或实际影响，禁止出现"业务影响"字样), action: string(自然句子给出下一步动作，可不写，禁止出现"建议动作"字样)}。禁用"推荐转化能力极弱/市场抢占能力不足/流失潜在用户/强化首位推荐内容权重/针对性布局/形成闭环/赋能业务"等生硬措辞；称呼用"我们/我方/这个品牌"，不反复写产品通用名；没有证据的判断写"值得优先核查的是"等自然表述，不编造 */
  coreJudgments: unknown[];
  /** 问题卡列表，3-5个元素，每张卡固定结构。title：概括业务矛盾的标题（如“高提及低推荐：推荐转化断层”，仅数据支持时才用）；summary：一句话判断，解释标题不重复；detail：150-230字完整自然段，先用真实指标讲现象再讲对GEO业务意味着什么，关键数字列入highlights，禁“数据依据：”等标签句式；highlights：3-5个片段，逐字复制自detail；quotes：0-2条，仅从quoteCandidates选，{answerId逐字复制，text为候选answer连续原文、保留完整句子、删节用……、约100-220字、禁改写，platform逐字复制，source证据说明}，无合适给[]；harms：恰好3条各有侧重，禁断言已发生销量/转化损失；action：{when与紧迫性匹配，steps恰好3条：优先处理什么(优先引用opportunities未覆盖机会)、补什么信息证据、用什么指标复测}。原因未验证写“可能与…有关”；小样本0次不推导为无竞争力；不同分母的提及与推荐不写成转化漏斗；跨平台结论须有分平台数据；原始回答中医学表述只是监测证据 */
  issues: unknown[];
  /** 信源生态现状矩阵，5-7个元素。items schema: {layer: string(信源层，如权威医学平台/搜索引擎/百科类/问答社区/社媒UGC/电商阵地/新闻媒体), current: string(该层现状描述), quality: string(质量评估), level: string(问题级别，只能是高/中/低之一)} */
  sourceMatrix: unknown[];
  /** AI回答现状推断评估，4-6个元素。items schema: {intentType: string(意图类型/问题分类，须从输入concernSamples的真实监测问题归纳，如疾病知识类/用药咨询类/品牌对比类/购买决策类/安全性类), sampleQuestion: string(示例问题，优先逐字引用输入concernSamples中的真实问题原文，禁止虚构), assessedAnswer: string(基于输入真实数据的推断结论：每条必须先摆出facts中的具体数据再下推断，至少引用一个输入中出现的真实数值，如指标值、态度占比、引用来源占比、竞品对比数字、排名均值；禁止脱离数据的主观臆断；数据不足以支撑结论时只写基于现有数据看到什么、值得优先核查什么，不下绝对定性), risk: string(风险描述，须承接assessedAnswer引用的数据发现)} */
  aiAnswerAssessment: unknown[];
};
// ---- end:geo_report_diagnostic_analysis_1 ----

// ---- plugin:geo_report_strategy_analysis_1 ----
// ============================================================
// 插件 geo_report_strategy_analysis_1 (GEO 报告策略分析) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export type GeoReportStrategyAnalysisOneInput = {
  /** 产品的 GEO 监测指标 facts JSON 文本（含 13 项指标值、竞品对比表含各竞品名与企业、平台回答分布、态度分布、产品资料） */
  text: string;
};

/**
 * const input: GeoReportStrategyAnalysisOneInput = { text };
 * capabilityClient.load('geo_report_strategy_analysis_1').call<GeoReportStrategyAnalysisOneOutput>('textToJson', input)
 * 直接返回此类型，无 .data 包装，直接解构使用：
 * const { competitorInsights, positioningConclusion, phases, ... } = result;
 * 返回值形如：
 *   {"competitorInsights":[],"positioningConclusion":"示例文本","phases":[],"risks":[],"mechanisms":[]}
 */
export type GeoReportStrategyAnalysisOneOutput = {
  /** 六竞品 GEO 势能对标分析列表，恰好 6 个元素，items schema: {competitor: string(竞品名，必须来自输入竞品表), company: string(竞品企业), typeInfo: string(类型/上市信息描述), contentThickness: string(内容语料厚度/GEO势能评估), weaknessOpportunity: string(竞品弱点与我方机会)} */
  competitorInsights: unknown[];
  /** 卡位结论，100-200字，基于竞品对比数据给出我方差异化卡位建议 */
  positioningConclusion: string;
  /** 三阶段优化路线，恰好 3 个元素，顺序固定，items schema: {phase: string(阶段名，只能是"第一阶段：立即行动"/"第二阶段：系统建设"/"第三阶段：规模化与复测"之一), window: string(时间窗口), goal: string(阶段目标), actions: Array<string>(3-5条执行动作), metrics: string(验收指标)} */
  phases: unknown[];
  /** 六大风险控制，恰好 6 个元素，items schema: {name: string(风险名), description: string(风险描述), control: string(控制措施)} */
  risks: unknown[];
  /** 三个常态化机制，恰好 3 个元素，items schema: {name: string(机制名，只能是"数据与口径复核机制"/"内容与信源运营机制"/"医学与合规审核机制"之一), description: string(机制说明，含执行频次建议)} */
  mechanisms: unknown[];
};
// ---- end:geo_report_strategy_analysis_1 ----

// ---- plugin:geo_report_section_intro_1 ----
// ============================================================
// 插件 geo_report_section_intro_1 (GEO 报告章节开篇生成) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export type GeoReportSectionIntroOneInput = {
  /** 产品的 GEO 监测指标 facts JSON 文本（含 13 项指标值、竞品对比表、平台回答分布、态度分布、未覆盖机会清单、监测问题样例、产品资料） */
  text: string;
};

/**
 * const input: GeoReportSectionIntroOneInput = { text };
 * capabilityClient.load('geo_report_section_intro_1').call<GeoReportSectionIntroOneOutput>('textToJson', input)
 * 直接返回此类型，无 .data 包装，直接解构使用：
 * const { metricPanoramaIntro, geoDiagnosisIntro } = result;
 * 返回值形如：
 *   {"metricPanoramaIntro":"示例文本","geoDiagnosisIntro":[]}
 */
export type GeoReportSectionIntroOneOutput = {
  /** 03指标全景开篇分析：一个完整自然段（约180-260字），放在03章节标题与指标卡片之间，回答"把这些指标放在一起，我们当前整体处于什么状态"。只选3-5个最有解释力的真实指标数值（品牌在AI回答中是否容易被看见、覆盖了多少问题与平台；被提到之后明确推荐与推荐位置表现如何；与同组竞品最值得关注的差距或优势是什么），每个数字说明其含义；结尾用一句自然的总结指出阅读下方指标时最该关注什么。禁止逐项复述全部指标，禁止重复执行摘要内容；领先、落后、表现均衡等不同情况必须按本期数据分别判断，禁止把"有可见度但缺推荐"写成固定结论模板；不用"数据依据/业务影响/建议动作"等机械标签，像熟悉业务的人给同事讲数据；引用数字必须逐字来自输入facts；不把提及率与推荐率称为转化漏斗；只使用当前产品当前周期的数据 */
  metricPanoramaIntro: string;
  /** 04 GEO现状诊断开篇分析：恰好2个自然段（合计约250-350字），放在04标题与4.1信源矩阵之间，回答"这些表现可能与什么有关，应从哪里着手核查和改善"，自然衔接4.1信源矩阵与4.2回答评估，禁止逐行复述两张表。第一段：结合原始回答、未覆盖问题与竞品表现，说明AI通常在哪些问题中提到或推荐我们、哪些场景仍然缺席或更倾向推荐竞品、当前最值得核查的内容短板，须引用真实指标数字。第二段：结合AI回答实际引用的URL与域名统计（输入的sourceDistribution），说明AI主要从哪些网站获取信息、这些来源能否帮助用户理解产品做出比较、后续应优先核对或补充哪类内容。引用来源只能用sourceDistribution域名统计数字，禁止使用四大AI平台回答数量；原因无证据时写"可能与…有关"，不写成已确认根因；引用集中或分散不能证明权威性高低；缺资料时基于已有数据说明核查方向，不编造诊断；不提已排除的旧指标，不写空泛行业背景与套话 */
  geoDiagnosisIntro: unknown[];
};
// ---- end:geo_report_section_intro_1 ----

// ---- plugin:geo_product_onboard_recognize_1 ----
// ============================================================
// 插件 geo_product_onboard_recognize_1 (GEO 导入产品智能识别) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export type GeoProductOnboardRecognizeOneInput = {
  /** 源库产品清单（完整产品名列表，用于匹配主产品和竞品） */
  source_product_list: string;
  /** 源库问题清单（包含问题 id 和问题正文的对应列表，用于问题匹配） */
  source_question_list: string;
  /** 用户上传 Excel 中提取的产品行数据（包含产品名称、品牌名、竞品标注等信息） */
  user_product_rows: string;
  /** 用户上传 Excel 中提取的问题文本列表 */
  user_question_list: string;
};

/**
 * const input: GeoProductOnboardRecognizeOneInput = { source_product_list, source_question_list, user_product_rows, ... };
 * capabilityClient.load('geo_product_onboard_recognize_1').call<GeoProductOnboardRecognizeOneOutput>('textToJson', input)
 * 直接返回此类型，无 .data 包装，直接解构使用：
 * const { mainProduct, mainProductBrand, planName, ... } = result;
 * 返回值形如：
 *   {"mainProduct":"示例文本","mainProductBrand":"示例文本","planName":"示例文本","competitors":[],"competitorUnmatched":[],"promptIds":[],"questionUnmatched":[]}
 */
export type GeoProductOnboardRecognizeOneOutput = {
  /** 识别出的主产品，取值必须是「源库产品清单」中的某个完整产品名，无法确定输出空字符串 */
  mainProduct: string;
  /** 主产品对应的品牌名（如 Excel 中的品牌名称列），无法确定输出空字符串 */
  mainProductBrand: string;
  /** 按主产品名去掉剂型后缀的建议采集计划名（如「注射用示例成分H」→「磷酸左奥硝唑酯」），无法确定输出空字符串 */
  planName: string;
  /** 竞品列表，每个元素必须是「源库产品清单」中的某个完整产品名（字符串类型），不得编造清单外名称 */
  competitors: unknown[];
  /** 用户文件中标注为竞品但在源库清单中找不到对应的产品名称（字符串类型），找不到时输出空数组 */
  competitorUnmatched: unknown[];
  /** 用户问题清单匹配到的源库问题 id 列表（字符串类型），每个元素必须是「源库问题清单」中出现的完整问题 id，不得编造 */
  promptIds: unknown[];
  /** 用户问题清单中在源库问题清单里找不到匹配的问题正文（字符串类型），找不到时输出空数组 */
  questionUnmatched: unknown[];
};
// ---- end:geo_product_onboard_recognize_1 ----
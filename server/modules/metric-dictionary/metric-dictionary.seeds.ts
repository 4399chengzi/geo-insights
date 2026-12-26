export interface MetricDicSeed {
  metricCode: string;
  metricName: string;
  aliases: string[];
  groupNo: number;
  groupName: string;
  sortOrder: number;
  priority: 'P0' | 'P1';
  plainDefinition: string;
  definition: string;
  businessValue: string;
  formula: string;
  calculationNotes: string;
  exampleTemplate: string;
  dataSource: string;
  enabled: boolean;
}

export const METRIC_DIC_SEEDS: MetricDicSeed[] = [
  {
    metricCode: 'brand_mention_rate',
    metricName: '品牌提及率',
    aliases: ['提及率'],
    groupNo: 1,
    groupName: '品牌可见度',
    sortOrder: 1,
    priority: 'P0',
    plainDefinition: 'AI回答用户问题时，有多少条会提到目标品牌。',
    definition: '在全部有效回答中，提到目标品牌的回答所占比例。',
    businessValue: '判断品牌是否进入AI的候选集合，并发现哪些平台或问题中品牌长期缺席。',
    formula: '提及目标品牌的有效回答数 ÷ 可评估的有效回答数 × 100%',
    calculationNotes:
      '只出现品牌名也算提及，但提及不等于推荐。同一回答多次出现同一品牌只计1次。',
    exampleTemplate:
      '{monthLabel}，{category}在{denominator}条可评估回答中被提到{numerator}次，品牌提及率为{rate}%。',
    dataSource: 'report_mention_run_product',
    enabled: true,
  },
  {
    metricCode: 'question_coverage',
    metricName: '问题覆盖率',
    aliases: [],
    groupNo: 1,
    groupName: '品牌可见度',
    sortOrder: 2,
    priority: 'P0',
    plainDefinition: '监测的一批问题里，有多少问题至少被AI提到过一次目标品牌。',
    definition: '在当前周期有有效回答的监测问题中，至少有一次提到目标品牌的问题比例。',
    businessValue: '找到品牌完全没有进入回答的问题，将差距转成内容选题和优化任务。',
    formula: '至少一次提到品牌的去重问题数 ÷ 至少有一次有效回答的去重问题数 × 100%',
    calculationNotes: '同一道问题无论提及1次还是500次，都只算覆盖1道问题。',
    exampleTemplate:
      '{monthLabel}，{category}监测的{promptTotal}道问题中，{promptMentioned}道至少有一次提到品牌，问题覆盖率为{rate}%。',
    dataSource: 'report_mention_run_product',
    enabled: true,
  },
  {
    metricCode: 'platform_coverage',
    metricName: '跨平台覆盖度',
    aliases: [],
    groupNo: 1,
    groupName: '品牌可见度',
    sortOrder: 3,
    priority: 'P1',
    plainDefinition: '在有有效回答的主流AI平台中，有多少平台会提到目标品牌。',
    definition: '至少有一次提到目标品牌的平台，占本期有有效样本平台的比例。',
    businessValue: '判断品牌是否只在个别平台可见，并安排平台专项优化。',
    formula: '提到品牌的去重平台数 ÷ 有有效样本的去重平台数 × 100%',
    calculationNotes: '没有有效样本的平台不进入分母。该指标不代表平台用户覆盖率。',
    exampleTemplate:
      '{monthLabel}，{category}在有有效样本的{totalPlatforms}个平台中被{coveredPlatforms}个平台提及，跨平台覆盖度为{rate}%。',
    dataSource: 'report_mention_run_product',
    enabled: true,
  },
  {
    metricCode: 'explicit_recommendation_rate',
    metricName: '明确推荐率',
    aliases: ['推荐率'],
    groupNo: 2,
    groupName: '推荐与位置',
    sortOrder: 1,
    priority: 'P0',
    plainDefinition: 'AI不只是提到品牌，而是明确建议用户选择或考虑该品牌的比例。',
    definition: '在全部有效回答中，明确正向推荐目标品牌的回答所占比例。',
    businessValue:
      '区分“被看见”和“被选择”，判断品牌是否缺少足够有说服力的推荐理由。',
    formula: '明确推荐目标品牌的回答数 ÷ 可判断的有效回答数 × 100%',
    calculationNotes:
      '以下情况算明确推荐：\n- 建议选择该产品\n- 推荐优先考虑该产品\n- 将该产品列入明确推荐方案\n- 明确说明该产品更适合当前问题或场景\n\n以下情况不算明确推荐：\n- 只介绍产品\n- 只列出品牌名称\n- 负面提及\n- 中性对比但未表达选择倾向\n- 无法判断推荐态度',
    exampleTemplate:
      '{monthLabel}，{category}在{denominator}条可判断回答中被明确推荐{numerator}次，明确推荐率为{rate}%。',
    dataSource: 'report_recommendation_rate_run',
    enabled: true,
  },
  {
    metricCode: 'conditional_average_rank',
    metricName: '有条件平均排名',
    aliases: [],
    groupNo: 2,
    groupName: '推荐与位置',
    sortOrder: 2,
    priority: 'P0',
    plainDefinition: 'AI给出明确推荐顺序时，目标品牌平均排在第几名。',
    definition: '只在品牌有明确推荐名次的回答中计算平均推荐位置。',
    formula: '目标品牌推荐名次之和 ÷ 有明确推荐名次的回答数',
    businessValue:
      '判断品牌被推荐时是否处于靠前位置，并识别“推荐次数少但位置靠前”的情况。',
    calculationNotes: '品牌缺席不能记为0。没有明确顺序的并列列举不进入计算。',
    exampleTemplate:
      '{monthLabel}，{category}在{ranked}条有明确推荐名次的回答中平均排名为第{avgRank}名。',
    dataSource: 'report_conditional_rank_run',
    enabled: true,
  },
  {
    metricCode: 'top3_recommendation_coverage',
    metricName: 'Top-3推荐覆盖率',
    aliases: ['Top-3', 'Top3'],
    groupNo: 2,
    groupName: '推荐与位置',
    sortOrder: 3,
    priority: 'P0',
    plainDefinition: '有多少条有效回答把目标品牌明确排进前三名。',
    definition: '在全部可判断的有效回答中，目标品牌进入推荐前三的回答比例。',
    formula: '目标品牌进入前三的回答数 ÷ 可判断的有效回答数 × 100%',
    businessValue: '判断品牌能否进入用户最可能关注的主要推荐候选名单。',
    calculationNotes: '没有明确推荐名次的回答不算Top-3命中。',
    exampleTemplate:
      '{monthLabel}，{category}在{denominator}条可判断回答中有{numerator}条把品牌排进推荐前三，Top-3推荐覆盖率为{rate}%。',
    dataSource: 'report_top3_coverage_run',
    enabled: true,
  },
  {
    metricCode: 'first_rank_coverage',
    metricName: '首位推荐覆盖率',
    aliases: ['首位推荐率'],
    groupNo: 2,
    groupName: '推荐与位置',
    sortOrder: 4,
    priority: 'P1',
    plainDefinition: '有多少条有效回答把目标品牌明确排在第一名。',
    definition: '在全部可判断的有效回答中，目标品牌位列推荐第一的回答比例。',
    formula: '目标品牌位列第一的回答数 ÷ 可判断的有效回答数 × 100%',
    businessValue: '识别品牌最有优势的场景，并判断距离成为AI默认首选还有多远。',
    calculationNotes: '必须存在明确的第一名判断，并列且无法判断顺序时不算首位推荐。',
    exampleTemplate:
      '{monthLabel}，{category}在{denominator}条可判断回答中有{numerator}条把品牌排在推荐第一，首位推荐覆盖率为{rate}%。',
    dataSource: 'report_first_rank_coverage_run',
    enabled: true,
  },
  {
    metricCode: 'competitor_mention_gap',
    metricName: '竞品提及率差',
    aliases: [],
    groupNo: 3,
    groupName: '竞品与声量份额',
    sortOrder: 1,
    priority: 'P0',
    plainDefinition: '用我方品牌提及率减去头部竞品提及率，看同一批问题里AI更常想到谁。',
    definition: '当前产品与指定头部竞品在同一回答集中的品牌提及率差值。',
    formula: '我方品牌提及率 − 头部竞品品牌提及率',
    businessValue: '判断当前最需要追赶的竞品，并识别品牌可见度差距。',
    calculationNotes:
      '必须使用同一周期、同一平台、同一问题集。结果直接显示为%，不要写“个百分点”。\n正数表示我方领先，负数表示我方落后。',
    exampleTemplate:
      '{monthLabel}，{category}品牌提及率为{ownRate}%，提及率最高竞品{gapName}为{gapRate}%，竞品提及率差为{gap}%（正数表示我方领先，负数表示我方落后）。',
    dataSource: '由report_mention_run_product计算',
    enabled: true,
  },
  {
    metricCode: 'monitored_brand_voice_share',
    metricName: '监测品牌声量份额',
    aliases: ['监测声量份额', '声量份额'],
    groupNo: 3,
    groupName: '竞品与声量份额',
    sortOrder: 2,
    priority: 'P1',
    plainDefinition: '在当前监测的这一批可比产品里，目标品牌占全部产品提及的多少。',
    definition:
      '目标产品的去重“回答—产品”提及对数，占当前业务组全部监测产品提及对数之和的比例。',
    formula: '目标产品提及对数 ÷ 当前业务组全部监测产品提及对数 × 100%',
    businessValue:
      '观察同一竞争产品池里，AI的产品注意力主要分给了谁，以及声量被哪些竞品拿走。',
    calculationNotes:
      '产品范围是当前业务组配置的直接可比产品，不是所有自有产品，也不是真实市场份额。\n\n如果一条回答同时提到多个产品：\n- 每个被提到的产品分别获得1个提及对\n- 分母按被提到的产品数量相应增加\n- 同一回答重复出现同一产品只计1次',
    exampleTemplate:
      '{monthLabel}，当前业务组全部监测产品共{voiceTotal}个“回答—产品”提及对，{category}占{ownVoice}个，监测品牌声量份额为{rate}%（一条回答同时提到多个产品时，每个被提到的产品分别计1个提及对，分母相应增加）。',
    dataSource: '由report_mention_run_product按当前业务组全部产品计算',
    enabled: true,
  },
  {
    metricCode: 'recommendation_win_rate',
    metricName: '推荐对比胜率',
    aliases: [],
    groupNo: 3,
    groupName: '竞品与声量份额',
    sortOrder: 3,
    priority: 'P1',
    plainDefinition: '我方和竞品同时被AI推荐时，我方排在竞品前面的比例。',
    definition: '在我方与竞品都有可比较推荐名次的回答中，我方领先竞品的次数比例。',
    formula: '我方领先竞品的次数 ÷ 双方可比较推荐名次的次数 × 100%',
    businessValue: '判断同场竞争时AI更倾向选择谁，并指导竞品对比内容建设。',
    calculationNotes: '共同出现太少时必须提示样本不足。并列结果不能算作我方胜出。',
    exampleTemplate:
      '{monthLabel}，{category}与竞品可比较推荐名次共{comparable}次，其中我方领先{win}次，推荐对比胜率为{rate}%。',
    dataSource: 'report_recommendation_win_rate_run',
    enabled: true,
  },
  {
    metricCode: 'citation_source_distribution',
    metricName: '引用来源分布',
    aliases: [],
    groupNo: 4,
    groupName: '引用与来源',
    sortOrder: 1,
    priority: 'P0',
    plainDefinition:
      'AI回答引用了哪些网站，每个网站占全部引用的多少。',
    definition:
      '按去重后的“回答—URL”引用对统计各来源网站占比：同一条回答重复引用同一链接只计1次，同一回答引用同域名下不同页面分别计算，不同回答引用同一链接也分别计算；四大AI平台合并统计，不按平台分组。URL先规范化（主机名小写、去#片段、去追踪参数），再按域名汇总（仅合并 www 前缀，其他子域名分别统计）。',
    formula:
      '某网站去重“回答—URL”引用对数 ÷ 全部去重“回答—URL”引用对数 × 100%',
    businessValue:
      '找出AI经常引用的网站，帮助业务决定优先在哪些来源建设和完善内容。被频繁引用不代表来源一定权威。',
    calculationNotes:
      '没有引用链接的回答不进入统计；无法解析为有效HTTP/HTTPS链接的记录不计；超过Top10的来源合并为“其他来源”，分母始终是全部引用次数。',
    exampleTemplate:
      '{monthLabel}，{category}的AI回答共引用{citationTotal}个去重“回答—URL”引用对，最常引用的来源是{topSource}（{topCount}次，{rate}%）。',
    dataSource: 'geo_answer_citations（源表 task_unit_attempts.citations）',
    enabled: true,
  },
  {
    metricCode: 'brand_attitude_distribution',
    metricName: '品牌态度分布',
    aliases: [],
    groupNo: 5,
    groupName: '品牌认知',
    sortOrder: 1,
    priority: 'P0',
    plainDefinition:
      'AI提到品牌时，是明确肯定、客观介绍、指出问题，还是同时表达了优点和限制。',
    definition:
      '逐条判断AI回答对目标产品的评价，将可判断回答分为正向、中性、负向和混合。',
    formula:
      '某态度回答数 ÷ 可评价态度回答数 × 100%（可评价态度回答数 = 正向 + 中性 + 负向 + 混合）',
    businessValue:
      '优先定位负向和混合评价对应的原文，判断是认知错误、场景限制还是确实存在的内容短板。',
    calculationNotes:
      '正向：回答对产品有明确肯定、推荐、优势评价或积极效果描述。\n中性：只做客观介绍、列举产品、说明成分或使用信息，没有明确夸奖或批评。\n负向：明确指出产品整体缺点、风险、不适合或不推荐。\n混合：同一回答同时表达明显优势和限制，不能简单归入正向或负向。\n\n不确定、未提及、无法确认评价对象的回答不进入分母，应进入人工复核。',
    exampleTemplate:
      '{monthLabel}，{category}可评价态度回答共{evaluable}条：正向{positive}条（{positiveRate}%）、中性{neutral}条、负向{negative}条、混合{mixed}条。',
    dataSource: 'report_product_attitude_run',
    enabled: true,
  },
  {
    metricCode: 'uncovered_opportunity_list',
    metricName: '未覆盖机会清单',
    aliases: [],
    groupNo: 6,
    groupName: '用户意图与场景覆盖',
    sortOrder: 1,
    priority: 'P1',
    plainDefinition: '列出那些AI推荐了竞品、却没有推荐或提到我方产品的问题。',
    definition: '识别我方产品缺席、竞品出现的监测问题，并按重复出现次数排序。',
    formula: '机会强度可参考问题重复次数；如果使用业务权重，则必须事先配置权重规则。',
    businessValue: '把抽象的品牌差距转换成可以分派、制作和复测的具体内容选题。',
    calculationNotes: '机会排序不代表真实搜索量。没有搜索需求数据时不得编造流量。',
    exampleTemplate:
      '{monthLabel}，共识别出{opportunityCount}条竞品被推荐而我方缺席的机会点，最集中的是「{topConcern}」（{topPlatform}）。',
    dataSource: 'report_opportunity_run',
    enabled: true,
  },
];

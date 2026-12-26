export const SITE_NAMES: Record<string, string> = {
  'bohe.cn': '博禾医生',
  'mfk.com': '民福康',
  'dayi.org.cn': '中国医药信息查询平台',
  '39.net': '39健康网',
  'youlai.cn': '有来医生',
  'dxy.com': '丁香园',
  'dxy.cn': '丁香园',
  'sohu.com': '搜狐',
  'xiaohongshu.com': '小红书',
  'sciencedirect.com': 'ScienceDirect',
  'nhsa.gov.cn': '国家医保局',
  'nmpa.gov.cn': '国家药监局',


  'miaoshou.com': '妙手医生',
  'miaoshou.net': '妙手医生',
  '120ask.com': '有问必答网',
  'fh21.com.cn': '飞华健康网',
  'baike.baidu.com': '百度百科',
  'health.baidu.com': '百度健康',
  'live.baidu.com': '百度健康',
  'mp.weixin.qq.com': '微信公众号',
  'h5.baike.qq.com': '腾讯医典',
  'thepaper.cn': '澎湃新闻',
  'xinhuanet.com': '新华网',
  'people.com.cn': '人民网',
  'cctv.com': '央视网',
  'gov.cn': '中国政府网',
  'qq.com': '腾讯网',
  '163.com': '网易',
  'sina.com.cn': '新浪',
  'zhihu.com': '知乎',
  'baidu.com': '百度',
  'weibo.com': '微博',
  'toutiao.com': '今日头条',
  'jd.com': '京东',
  'suning.com': '苏宁易购',
  'smzdm.com': '什么值得买',
  'sm.cn': '神马搜索',
  'china.com': '中国网',
  'kepuchina.cn': '科普中国',
  'cnr.cn': '央广网',
  'cnpharm.com': '中国医药报',
  'xiaohe.cn': '小荷健康',
  'xiaohe-jiankang.com': '小荷健康',
  'jianke.com': '健客网',
  'familydoctor.com.cn': '家庭医生在线',
  'xinglinpukang.com': '杏林普康',
  'yilianmeiti.com': '医联媒体',
  'chunyuyisheng.com': '春雨医生',
  'xywy.com': '寻医问药网',
  '91160.com': '就医160',
  'tongrentangmall.com': '同仁堂大药房',
  'ziyimall.com': '紫一健康商城',
  'yaofangwang.com': '药房网',
  'yaopinnet.com': '药品网',
  '111.com.cn': '1药网',
  '315jiage.cn': '315价格网',
  'cndzys.com': '大众养生网',
  'pingguolv.com': '苹果绿养生网',
  '39yst.com': '39养生',
  'yaozh.com': '药智数据',
  'pharmcube.com': '医药魔方',
  'medlive.cn': '医脉通',
  'yiigle.com': '中华医学期刊网',
  'wanfangdata.com.cn': '万方数据',
  'cnki.net': '中国知网',
  'cqvip.com': '维普期刊',
  'sinomed.ac.cn': '中国生物医学文献数据库',
  'msdmanuals.cn': '默沙东诊疗手册',
  'msdmanuals.com': '默沙东诊疗手册',
  'merckmanuals.com': '默沙东诊疗手册',
  'jksb.com.cn': '健康时报网',
  'bjnews.com.cn': '新京报',
  'hebtv.com': '河北网络台',
  'cqn.com.cn': '中国质量新闻网',
  'wjw.beijing.gov.cn': '北京市卫生健康委',
  'wsjkw.sh.gov.cn': '上海市卫生健康委',
  'zyj.beijing.gov.cn': '北京市中医管理局',
  'mpa.gd.gov.cn': '广东省药监局',
  'pubmed.ncbi.nlm.nih.gov': 'PubMed',
  'pmc.ncbi.nlm.nih.gov': 'PubMed Central',
  'ncbi.nlm.nih.gov': '美国 NCBI',
  'dailymed.nlm.nih.gov': 'DailyMed 药品标签库',
  'accessdata.fda.gov': '美国 FDA',
  'fda.gov': '美国 FDA',
  'pmda.go.jp': '日本药品医疗器械局',
  'mayoclinic.org': '妙佑医疗国际',
  'drugs.com': 'Drugs.com',
  'europepmc.org': 'Europe PMC',
  'bvsalud.org': '全球健康图书馆 BVS',
  'springer.com': 'Springer',
  'onlinelibrary.wiley.com': 'Wiley',
  'tandfonline.com': 'Taylor & Francis',
  'academic.oup.com': '牛津学术',
  'fass.se': '瑞典药品数据库',
  'base-donnees-publique.medicaments.gouv.fr': '法国药品数据库',
  '99.com.cn': '99健康网',
  'renrendoc.com': '人人文库',
  'zhihuiya.com': '智慧芽',
};

const PUBLIC_SECOND_LEVEL_SUFFIXES = new Set([
  'com.cn',
  'org.cn',
  'gov.cn',
  'net.cn',
  'edu.cn',
  'ac.cn',
  'gouv.fr',
  'go.jp',
  'co.jp',
  'co.uk',
]);

export const PLATFORM_LABELS: Record<string, string> = {
  deepseek: 'DeepSeek',
  qwen: '通义千问',
  doubao: '豆包',
  yuanbao: '腾讯元宝',
};

export const platformLabelOf = (platform: string): string =>
  PLATFORM_LABELS[platform] || platform;

export const siteLabelOf = (domain: string): string => {
  let current = String(domain ?? '').trim().toLowerCase();
  for (;;) {
    if (SITE_NAMES[current]) return SITE_NAMES[current];
    const firstDot = current.indexOf('.');
    if (firstDot < 0) return domain;
    const rest = current.slice(firstDot + 1);
    if (PUBLIC_SECOND_LEVEL_SUFFIXES.has(rest)) return domain;
    const parts = rest.split('.');
    if (parts.length <= 1) return domain;
    current = rest;
  }
};

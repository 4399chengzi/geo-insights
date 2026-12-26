# GEO Insights · 生成式搜索洞察

用看板、引用统计和可编辑报告追踪品牌在生成式搜索结果中的表现。适合从一个问题出发，比较不同来源的引用，再将分析结果整理为下一轮优化计划。

| 要修改的功能 | 源码入口 |
| --- | --- |
| 工作台与报告编辑器 | client/src/pages/geo-agent、client/src/pages/report-editor |
| 指标定义、看板、引用统计 | server/modules/metric-dictionary、dashboard、citation-stats |
| 报告生成与访问控制 | server/modules/geo-report、server/modules/report-access |
| 数据源与管理配置 | server/modules/developer |

脱敏版移除了历史报告、产品档案、企业标识和人员名单。示例组是占位内容，空白看板不代表实际监测结果。

## 从源码构建

使用 Node.js 22.18 或更高版本、npm 10 或更高版本。在项目根目录运行以下命令，静态检查和构建无需接入业务库。

```sh
npm ci --ignore-scripts
npm run typecheck
npm run build
```

## 启动开发环境

项目使用 React、Vite、NestJS 和飞书妙搭 SDK。完整运行依赖妙搭的登录、应用数据库和平台能力。单独打开构建产物无法完成登录。

1. 在自己的妙搭应用中准备隔离的 PostgreSQL 开发库。对照 [表定义](server/database/schema.ts) 核对表结构和平台管理的字段。仓库不含完整建库迁移或初始业务数据。
2. 复制 [.env.example](.env.example) 为 `.env.local`，填入自己的妙搭开发配置。也可在已授权的环境执行 `lark-cli apps +env-pull --app-id <自己的应用ID> --as user --project-path .` 后核对配置。保留平台下发的其他必需变量。
3. 确认 `SUDA_DATABASE_URL` 实际指向开发库，`MIAODA_APP_ID` 属于自己的应用，`FORCE_DB_BRANCH=dev`。启动脚本只检查变量，无法判断数据库的真实归属。根据需要在平台重新绑定登录、存储和 server/capabilities 下的能力。
4. 运行 `npm run dev`，访问 http://localhost:8081 ，后端端口为 3001。平台身份接口不可用时，请在妙搭预览环境验证。

## 配置和验收

- 在开发库的 `geo_dev_settings` 中将 `developer_user_ids` 配置为测试用户 ID 的 JSON 数组。使用单独的普通账号核对报告可见范围。
- 如需 MySQL，在服务端配置 `GEO_MYSQL_HOST`、`GEO_MYSQL_PORT` 和 `GEO_MYSQL_PASSWORD`，在管理页面填写对应主机、库名和用户。建议使用只读账号，仅在测试产品接入写入时开启 `GEO_MYSQL_ALLOW_WRITES`。
- 如需同步权限名单，配置自己的飞书应用凭据与 `GEO_ROSTER_URL`、`GEO_ROSTER_DOCUMENT_ID`，仅授予测试文档读取权限。
- 用虚构品牌和少量测试问题检查时间筛选、引用统计与报告编辑。用未授权账号确认受限报告不可访问。

## 提交前检查

只提交源码和空值配置模板。请勿提交环境文件、令牌、数据库导出、访问名单、日志或真实业务样本。提交问题时请使用虚构数据复现。平台 SDK、模型服务与第三方素材遵循各自的使用条款。

## 许可证

本项目源码采用 [MIT 许可证](LICENSE)。

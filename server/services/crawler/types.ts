// ============================================================
// 通用采集引擎类型定义
// 移植自 Scrapy-mcp（Python MCP 采集服务器）的设计：
//   SpiderConfig（YAML 蜘蛛配置等价物）→ CrawlEngine（BFS 调度）
//   → Downloader（中间件）→ Spider（字段提取）→ Pipeline（清洗）
// ============================================================

/** 字段提取类型 */
export type FieldType = 'text' | 'attr' | 'html' | 'list';

/** 字段后处理变换 */
export type FieldTransform =
  | 'strip'       // 去首尾空白
  | 'int'         // 提取整数
  | 'float'       // 提取浮点数
  | 'absolute_url' // 相对 URL 转绝对 URL（需要 baseUrl 上下文）
  | 'lower'
  | 'upper'
  | 'trim_lines'; // 合并多余空白

/** 字段提取规则（等价 Scrapy-mcp crawl 工具的 fields 参数） */
export interface FieldRule {
  /** CSS 选择器或 XPath（// 开头） */
  selector: string;
  /** 提取类型：text 默认 / attr / html / list（多元素数组） */
  type?: FieldType;
  /** type=attr 时的属性名（href / src / data-*） */
  attr?: string;
  /** 后处理正则，取第一个捕获组，无捕获组取整串 */
  regex?: string;
  /** 后处理变换，可多个按序执行 */
  transform?: FieldTransform | FieldTransform[];
  /** 提取失败时的兜底值 */
  default?: unknown;
  /** 提取所有匹配项为数组（等价 type: 'list'） */
  multiple?: boolean;
}

/** 分页配置（判别联合：按 type 约束各自依赖字段，避免无效组合） */
export type PaginationConfig =
  | { type: 'none' }
  | {
      type: 'next_link';
      /** next_link 模式：下一页链接选择器（CSS/XPath） */
      selector: string;
      /** 最多抓取多少页（含起始页） */
      max_pages?: number;
    }
  | {
      type: 'url_pattern';
      /** url_pattern 模式：含 {page} 占位符的 URL 模板 */
      url_pattern: string;
      /** url_pattern 起始页（默认 1，从第 2 页开始抓） */
      start_page?: number;
      /** 最多抓取多少页（含起始页） */
      max_pages?: number;
    };

/** 抓取通用选项（SpiderConfig 与 SearchAndCrawlConfig 共用） */
export interface CrawlCommonOptions {
  /** 自定义请求头 */
  request_headers?: Record<string, string>;
  /** 请求间隔毫秒（默认 800，限速防封） */
  delay_ms?: number;
}

/** 蜘蛛配置（等价 Scrapy-mcp 的 YAML spider 文件） */
export interface SpiderConfig extends CrawlCommonOptions {
  /** 蜘蛛名称（listSpiders 返回） */
  name: string;
  /** 起始 URL 列表 */
  start_urls: string[];
  /** 域名白名单（空数组 = 不限） */
  allowed_domains?: string[];
  /** 每条数据容器的选择器（CSS/XPath）。为空时整页视为单条数据 */
  item_selector?: string;
  /** 字段提取规则 */
  fields?: Record<string, FieldRule>;
  /** 分页配置 */
  pagination?: PaginationConfig;
  /** 单次爬取最多页数（默认 10） */
  max_pages?: number;
  /** 最大链接深度（默认 2） */
  max_depth?: number;
  /** 最多条目数（默认 100） */
  max_items?: number;
}

/** 爬取统计（等价 Scrapy-mcp CrawlResult.stats） */
export interface CrawlStats {
  pages_crawled: number;
  items_scraped: number;
  errors: number;
  duration_seconds: number;
  requests_enqueued: number;
  requests_filtered: number;
}

/** 爬取结果 */
export interface CrawlResult<T = Record<string, unknown>> {
  items: T[];
  stats: CrawlStats;
}

/** 下载后的页面 */
export interface CrawledPage {
  url: string;      // 请求 URL
  finalUrl: string; // 重定向后的最终 URL
  status: number;
  html: string;
  isHtml: boolean;
}

/** 搜索并爬取详情页的配置（等价 Scrapy-mcp search_and_crawl 工具） */
export interface SearchAndCrawlConfig extends CrawlCommonOptions {
  /** 搜索 URL 模板，{query} 或 {q} 会被关键词替换 */
  search_url: string;
  /** 搜索关键词 */
  query: string;
  /** 搜索结果条目容器选择器（CSS/XPath） */
  result_item_selector?: string;
  /** 条目内链接选择器（默认 a） */
  result_link_selector?: string;
  /** 详情页字段提取规则（crawl 的 fields 格式） */
  fields?: Record<string, FieldRule>;
  /** 预置蜘蛛名（spiders 注册表），与 fields 二选一 */
  spider?: string;
  /** 最多抓取多少个详情页（默认 10，上限 50） */
  max_results?: number;
  /** 是否抓取每个详情页（false = 只返回搜索列表） */
  crawl_each_result?: boolean;
}

/** 单页抓取结果（等价 Scrapy-mcp scrape_page 工具） */
export interface ScrapePageResult {
  url: string;
  mode: 'raw' | 'text' | 'markdown' | 'schema';
  content: string;
  title?: string;
  schema?: Record<string, unknown>[];
  links?: string[];
  images?: string[];
}

/** 注册表里的蜘蛛元信息（等价 Scrapy-mcp list_spiders 工具） */
export interface SpiderMeta {
  name: string;
  description: string;
  start_urls: string[];
  item_selector?: string;
  fields: string[]; // 字段名列表
}

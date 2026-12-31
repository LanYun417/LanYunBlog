export interface Category {
  id: number;
  name: string;
  slug: string;
  parentId: number | null;
  description: string;
  sort: number;
  articleCount: number;
}

export interface CategoryNode extends Category {
  children: CategoryNode[];
}

export interface Tag {
  id: number;
  name: string;
  slug: string;
  color: string;
  articleCount: number;
}

export interface ArticleTag {
  name: string;
  slug: string;
  color: string;
}

export interface ArticleSummary {
  id: number;
  title: string;
  slug: string;
  summary: string;
  cover: string;
  categoryId: number | null;
  categoryName: string;
  categorySlug: string;
  author: string;
  status: 'draft' | 'published';
  isTop: boolean;
  views: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  tags: ArticleTag[];
}

export interface Article extends ArticleSummary {
  content: string;
}

/** 文章详情响应：正文 + 上一篇/下一篇 */
export interface ArticleDetailResponse {
  article: Article;
  prev: ArticleSummary | null;
  next: ArticleSummary | null;
}

export interface Link {
  id: number;
  name: string;
  url: string;
  avatar: string;
  description: string;
  /** 申请联系邮箱（仅后台可见） */
  email: string;
  sort: number;
  visible: boolean;
  createdAt: string;
}

export interface Album {
  id: number;
  name: string;
  description: string;
  cover: string;
  sort: number;
  createdAt: string;
  photoCount: number;
}

export interface Photo {
  id: number;
  albumId: number;
  url: string;
  name: string;
  description: string;
  sort: number;
  createdAt: string;
  /** 文件大小（字节），由服务端按 URL 解析文件得出，读取失败为 0 */
  size?: number;
}

export interface StoredFile {
  id: number;
  name: string;
  /** 用户上传时的原始文件名（与 name 相同；为空的老记录回落显示 name） */
  originalName: string;
  path: string;
  /** 内容哈希（sha1），秒传去重与展示用 */
  hash: string;
  url: string;
  mime: string;
  size: number;
  createdAt: string;
  /** 秒传命中：同内容文件此前已上传，本次未写盘 */
  duplicated?: boolean;
}

export interface SiteSettings {
  name: string;
  title: string;
  /** 首页横幅背景图，留空时回落到渐变 */
  banner: string;
  logo: string;
  favicon: string;
  keywords: string;
  description: string;
  footerText: string;
  icp: string;
  /** 备案号点击跳转地址（默认 https://beian.miit.gov.cn/，留空则不跳转） */
  icpUrl: string;
  /** 静态资源 URL 前缀（默认 uploads，修改后自动同步数据库历史链接） */
  uploadPrefix: string;
  /** 备案号旁悬挂的图标地址（用户自行上传，如工信部备案图标） */
  icpIcon: string;
  startDate: string;
  globalJs: string;
  globalCss: string;
  /** 文章正文打字机效果：逐字输出文字，图片依次淡入 */
  articleTypewriter: boolean;
  /** 打字机输出速度（字/秒），默认 600 */
  typewriterSpeed: number;
}

export interface AuthorSettings {
  nickname: string;
  avatar: string;
  bio: string;
  email: string;
  wechat: string;
  github: string;
  twitter: string;
  weibo: string;
  /** 社交方式展示顺序（逗号分隔的 key：email,wechat,github,weibo,twitter）；缺省项按默认顺序追加 */
  socialOrder: string;
}

export interface SiteStats {
  articles: number;
  categories: number;
  tags: number;
  views: number;
  runningDays: number;
}

/** 照片上传处理模式：默认有损 WebP / 无损 WebP / 原图原格式 */
export type UploadMode = 'default' | 'lossless' | 'original';

export interface PagedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SiteContext {
  site: SiteSettings;
  author: AuthorSettings;
  stats: SiteStats;
  categories: CategoryNode[];
  tags: Tag[];
  archives: Array<{ month: string; count: number }>;
}

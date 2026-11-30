# Swiss 设计与本地检查

本项目采用 Swiss / International Typographic Style：清晰的信息层级、无衬线字体、非对称栅格、左对齐、线条分隔、克制的色彩和黑白摄影。历史依据见[瑞士国家图书馆的介绍](https://www.nb.admin.ch/en/the-international-style-1950-1970)。

Swiss 是设计传统，不是一份规定所有网站字号和组件的统一 Web 标准。以下数字是本网站的设计契约，包含适合中文阅读的选择。lint 验证这份契约，不提供“官方 Swiss 认证”。

## 组件包调研

调研日期：2026-11-29。以下均链接到作者或维护方来源。

| 候选 | 实际内容 | 本项目的判断 |
| --- | --- | --- |
| [`@swiss-ui/core`](https://github.com/swiss-ui/core) | 社区 CSS 基础包，包含 reset、字体层级、12 栏栅格与布局工具；配合 tokens 使用；AGPL-3.0-only | 是真正面向 Swiss 排版的候选，但不是统一官方标准；没有直接引入源码或依赖 |
| [`@swiss-ui/tokens`](https://github.com/swiss-ui/tokens) | CSS / SCSS / JS token；也包含圆角、阴影等通用原语；AGPL-3.0-only | 仅安装 token 不能确保克制的 Swiss 组件规则 |
| [Codex Design · Swiss](https://codexdesign.io/design-systems/swiss) | 独立网站提供的 Swiss 规范、CSS 与 shadcn 主题 | 可作为视觉参考；与 OpenAI Codex 官方规范无关 |
| [ElementShelf · Swiss](https://elementshelf.com/designs/swiss) | 商业 React / shadcn 与 SwiftUI 组件集合，Swiss 集合需要对应付费权限 | 当前原生 HTML 项目无需为此引入 React，也未购买或复制付费组件 |
| [Swiss Post Design System](https://github.com/swisspost/design-system) | 瑞士邮政的企业品牌组件系统 | 名称中的 Swiss 不代表本项目选择的排版风格 |
| [Swiss-ai Design System](https://github.com/swiss-ai/design-system) | 基于 Material 3 的品牌系统 | 与所选视觉方向不同 |

最终选择：按这些历史设计原则独立编写原生 HTML / CSS 组件。网站继续零构建运行，不引入上述组件包；npm 中只有本地检查工具的开发依赖。新增样式沿用本仓库的 MIT 许可。

## Swiss Editorial v2

当前契约按这次明确的重构要求更新：去冗余、去口号、强网格、强排版对比。不是从 CSS 自动生成新的通过基线。旧版的头像、装饰红点、重复资料栏和导语均已移除。

## 字体与排版

字体和数值在 [assets/swiss-tokens.css](assets/swiss-tokens.css)，独立检查基线在 [design/swiss.json](design/swiss.json)，组件样式在 [assets/styles.css](assets/styles.css)。

- 展示与正文：`"Inter", "Helvetica Neue", "Noto Sans SC", "PingFang SC", sans-serif`。
- 元信息与代码：`"JetBrains Mono", "IBM Plex Mono", monospace`；编号、日期、技术标签、数据结果、状态徽章使用 `.mono`，开启 `tabular-nums`。
- [Inter](https://github.com/rsms/inter) 可变字体与 [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) 常规字体已随站点本地托管，运行时不请求字体 CDN。字体仍遵循各自 SIL OFL 1.1 许可，来源固定到上游提交、校验值及完整许可在 [assets/fonts/](assets/fonts/README.md)。
- 中文通过声明的 Noto Sans SC / PingFang SC / 系统无衬线字体回退。未分发商业 Helvetica 文件，也没有加入体积较大的完整 CJK 字体包。

| 用途 | 字号（默认根字号 16px） | 无单位行高 |
| --- | --- | --- |
| 身份事实、关注列表、工具介绍、文章正文 | 16px | 1.65 |
| 经历说明、文章摘要 | 15px | 1.65 |
| 项目副标题、导航、交互文字 | 14px | 1.5 |
| 板块编号、兴趣分类头、技术栈、状态徽章 | 13px | 1.5 |
| 日期、文章标签、项目类型、工具类别 | 12px | 1.5 |
| 内容标题 | 20px / 24px | 1.15 |
| 板块标题、首屏方向关键词 | 32px；方向关键词窄屏 24px | 1.15 |
| 首页主标识 | clamp(88px, 10vw, 144px) | 1.05 |

主标识字重 800、字距 -0.04em；内容标题 700、-0.03em。元信息常规字重 400，英文全大写分类头和索引使用 0.08em 字距。正文及标题左对齐，阅读宽度最多 64ch；不通过截断、隐藏或 line-clamp 压缩正文。

## 信息架构与内容

- 顺序固定为 `01 / ABOUT` → `02 / PROJECTS` → `03 / WRITING` → `04 / TOOLS`。主导航统一为「01 关于 / 02 经历 / 03 写作 / 04 工具」，指向对应站内锚点。首页滚动时更新唯一激活项，页尾可同时容纳写作与工具时，优先保留点击的锚点状态；手动滚至底部则标记工具区。
- `profile.identity` 是学校、专业和所在地的唯一身份说明，且只在首页 Hero 展示。项目资助机构属于具体经历的背景信息，可以出现在经历副标题中。
- Hero 不含头像、口号、重复资料条或内部路由按钮。外部入口读取 `profile.links`；目前只有已提供的 GitHub，公开邮箱可确认后添加，不生成虚假 Email / 简历 / RSS 地址。
- `about.focus` 固定为三条具体关注点；`about.groups` 按 TECH & SYSTEMS、DISCIPLINES、OFFLINE / LIFE 分组。技术兴趣以黑底白字强调，学科用深灰框，生活兴趣用纯文字。
- 经历数据使用 `period / type / title / subtitle / role / description / result / stack / badge`。角色、动作、成果分开存储；成果可强调，技术栈独立呈现。没有说明和技术栈的奖项不生成空白段落或虚构技能。
- **不推测日期或业绩**：现有资料大部分只有年份，按原精度保留；已知学年度使用 2025–2026 / 2024–2025。拿到真实月份或季度后再修改 `period`。文章发布日期不能当作参赛日期，~20% 提速来自原有经历。
- 写作使用紧凑编辑目录：日期、分类、标题与摘要、标签、阅读动作。当前摘要依据文章正文中的协作、性能实验、WAL / GC 内容重写；Markdown 正文保持原文。
- 工具保持两列强顶线，上方显示 Mono 类别，下方为「查看项目 ↗」。既有独立经历页、写作筛选页、工具页继续可访问，与首页使用相同数据和组件。

## 栅格、配色与组件

- 内容最大宽度 82rem，桌面端所有板块及 Hero 使用同一 12 栏网格；左 4 栏放索引 / 标题，右 8 栏放内容。首页关键词也从第 5 栏开始。
- 80rem 以下将经历徽章移至正文下方，避免窄桌面压缩内容；64rem 以下转为单栏；48rem 以下兴趣分组、经历行、写作目录和工具网格清晰重排。
- 间距基于 4px：0 / 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 / 64 / 96px。桌面页边距 32px，窄屏 16px。
- 纸白 `#F6F5F1`，主文字 / 主线 `#111111`，次级文字 `#4A4A4A`，辅助线 `#D8D6CE`，文章标签底色 `#EAE8E1`。次级线 1px、板块线 1.5px（实际像素会按设备像素比栅格化）。
- 信号红 `#D92323` 只用于板块编号、激活项、链接与交互、核心成果及键盘焦点；不用于纯装饰。所有组件直角，无阴影、毛玻璃、渐变、弹跳与装饰动画；悬停只即时改变颜色或下划线。
- class 与 CSS 属性值在契约中显式登记。不添加 inline style、`<style>`、远程 CSS / Web Font、JS `.style` 写入或动态 CSS。只有专用 `assets/fonts.css` 可以声明登记的本地 `@font-face`。

## 正文容错与缓存

所有正式 HTML 都保存完整的身份、关注点、兴趣、经历、文章列表与工具内容。JavaScript 增强搜索、分类、导航和文章弹窗；内容展示不以脚本成功为前提。

- 唯一内容源仍是 `content/site.js`、`content/blogs.js` 与 Markdown。`assets/templates.js` 同时供浏览器和本地同步工具使用，不维护第二套模板。
- 修改内容或 JS / CSS 后运行 `npm run sync:content`，把正文和资源内容哈希写入四个 HTML。发布时直接发布这些静态文件，不需要构建服务。`npm run lint` 检查快照与资源版本是否过期，不会自动覆盖文件。
- 每个数据脚本、模板、应用脚本及 CSS 的 URL 都带自身内容版本，避免数据结构升级时混用旧缓存。
- 数据缺失或格式过旧时，应用保留 HTML 正文；搜索控件在交互初始化成功后才显示。文章「阅读」是原生链接，正常时打开弹窗，脚本不可用时可直接访问 Markdown 原文。
- 同步工具使用 Acorn 读取普通对象 / 数组字面值，不执行内容配置中的 JavaScript 表达式。

## 本地命令

网站预览依然只需 Python 3：

```bash
python3 -m http.server 8000
```

首次使用 lint 需要 Node.js 20.19+，在项目根目录执行：

```bash
npm ci
npx playwright install chromium
npm run sync:content
npm run lint
```

Playwright 的浏览器需要匹配其版本，见[维护方安装说明](https://playwright.dev/docs/browsers)。Linux 如果缺少系统库，可在允许安装系统依赖的环境中使用 `npx playwright install --with-deps chromium`。已有兼容 Chromium 时，也可通过环境变量 `SWISS_LINT_BROWSER_EXECUTABLE=/absolute/path/to/chromium` 指定；默认使用 Playwright 安装的版本。

| 命令 | 检查内容 |
| --- | --- |
| `npm run sync:content` | 同步四页完整正文及脚本 / CSS 的内容版本 |
| `npm run lint` | 源码检查通过后运行浏览器检查；任一失败均返回非零退出码 |
| `npm run lint:static` | 仅源码检查，不需要浏览器 |
| `npm run lint:browser` | 仅浏览器渲染与交互检查 |
| `npm test` | 静态 lint 的正例、负例和 token 漂移回归测试 |
| `npm run test:browser` | 注入错误字体、行距、圆角、对比度、栅格、等宽数字、红色用途与对齐，验证检查能抓到问题 |
| `SWISS_LINT_SCREENSHOTS=1 npm run lint` | 同时保存桌面 / 手机截图至被 Git 忽略的 `.cache/swiss-lint/` |

默认检查会自动启动随机端口的本地服务器，并在完成或失败后关闭服务器和浏览器；不会部署或改写网站文件。缺少浏览器会明确报错，不会悄悄跳过检查。

源码检查使用 PostCSS、CSS selector / value parser、parse5 和 Acorn 解析 CSS、HTML、JS；扫描正式站点的 HTML / CSS / JS，排除隐藏目录、node_modules、scripts 与 design。未登记的样式表也会报错。JS 模板的静态 class 先检查，插值生成的 class 再由浏览器检查。

浏览器在 320 / 390 / 768 / 1024 / 1025 / 1280 / 1440px 检查全部正式 HTML 页，验证本地字体实际加载、字体栈、字号、行距、字重、等宽数字、红色用途、直角、栅格和垂直基线、对比度、横向溢出、64ch 阅读宽度、桌面两行经历说明、完整内容和资源加载。逐篇打开文章并用 Escape 关闭，同时验证搜索、空状态、各分类、自建和删除分区，以及桌面和手机的四个导航锚点与激活状态。另在禁用 JS、数据请求失败、旧版数据混入三种情况下检查四页 × 两档宽度，确认完整正文仍可见且文章保有原文链接。

## 后续更新

1. 修改内容时继续编辑 `content/site.js`、`content/blogs.js` 和 Markdown，通常不需要动设计契约；随后运行 `npm run sync:content` 同步 HTML。
2. 新组件先复用已有 token 和组件；确需新增时，在 CSS、HTML / JS 和 `design/swiss.json` 同步登记。不要从当前 CSS 自动重建契约来消除报错。
3. 有意修改设计基础时，同时更新 token CSS、契约和本文档中的理由，再运行全部检查并审阅截图。
4. 日常更新至少运行 `npm run lint`；修改 lint 本身时另运行两组回归测试。

检查边界：字体检查针对声明和浏览器 computed style，不能证明每个汉字实际使用的字体文件；系统回退会影响字形。自动检查覆盖登记的视口与上述交互状态，不能穷尽全部浏览器、全部交互或代替对排版美感的人工判断。

## 发布兼容性

发布前合入远端新增的实习、活动、奖学金与工具；无公开链接的工具只显示发布状态。保留 `article.html?post=...` 旧入口，使用当前阅读弹窗与原文链接。Markdown 表格沿用正文排版，全部左对齐并在窄屏横向滚动，不注入内联样式。

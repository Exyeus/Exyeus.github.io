# T_IM Personal Homepage

一个完全静态、零构建的 GitHub 个人主页。它只使用 HTML、CSS 和原生 JavaScript，运行与部署不需要 Node.js、打包器或 GitHub Actions。可选的本地 Swiss lint 使用 Node.js 20.19+ 和开发依赖。

## 目录结构

```text
.
├── index.html                 # 个人信息页
├── projects.html              # 项目经历页
├── blogs.html                 # 博客页
├── resources.html             # 资源工具页
├── .nojekyll                  # 让 GitHub Pages 原样发布静态文件
├── assets/
│   ├── swiss-tokens.css       # Swiss 字体、行距、配色与间距 token
│   ├── fonts.css              # 本地 Inter / JetBrains Mono 字体声明
│   ├── fonts/                 # 字体文件、来源与 SIL OFL 许可
│   ├── styles.css             # 共用 Swiss Editorial 组件与响应式布局
│   ├── templates.js           # HTML 正文与浏览器共用的内容模板
│   ├── app.js                 # 搜索、导航和文章弹窗增强
│   ├── markdown.js            # 内置的轻量 Markdown 渲染器
│   └── favicon.svg
└── content/
    ├── site.js                # 个人信息、项目经历、关于我、资源工具
    ├── blogs.js               # 博客元数据目录
    └── blogs/*.md             # 博客正文
```

## 本地预览

HTML 自带完整正文，脚本不可用时仍能阅读主页和打开 Markdown 原文。文章弹窗通过浏览器 `fetch` 读取正文，请用本地 HTTP 服务预览：

```bash
python3 -m http.server 8000
```

然后访问：

```text
http://localhost:8000
```

Python 3 通常已经预装在 Linux 与多数开发环境中。也可以使用 VS Code 的 Live Server 扩展。

## 修改个人信息

打开 `content/site.js`。其中所有内容均为普通 JavaScript 对象：

- `profile`：姓名、唯一身份说明、三个研究 / 工程方向与外部链接；
- `about.focus`：三条具体关注点；`about.groups`：技术、学科与生活兴趣；
- `projects`：时间、类型、实际项目名、资助 / 比赛副标题、角色、动作、成果、技术栈与徽章；
- `resources`：项目、工具和资源链接；

项目时间仅填写真实已知的精度，没有月份时保留年份；`result` 和 `stack` 可以留空。Hero 只显示 `profile.links` 中已提供的外链，公开邮箱可用 `mailto:` 添加。

在对应列表中复制一个 `{ ... }` 对象即可增加条目，删除对象即可移除条目。注意相邻对象之间要保留英文逗号。

修改内容后，在项目根目录同步 HTML 正文并检查：

```bash
npm run sync:content
npm run lint
```

然后刷新预览：个人信息在 `index.html`、项目经历在 `projects.html`、资源工具在 `resources.html`。只需维护 `content/site.js` 和 `content/blogs.js`，不手动重复编辑 HTML 内容。同步工具会更新已提交 HTML 中的静态正文及脚本 / CSS 的内容版本；部署时仍直接发布 HTML，无需构建服务。

## 新增博客

先在 `content/blogs.js` 顶部的 `BLOG_SECTIONS` 数组中维护分区，例如 `"技术"`、`"想法"`、`"书摘"`。增加一个字符串即新建分区，删除一个字符串即移除；也可在 Blogs 页面用“新建分区”临时创建自定义分区，分区会保存在当前浏览器中并可用 × 删除。

### 第一步：创建 Markdown 文件

在 `content/blogs/` 中创建文件，例如：

```text
content/blogs/my-new-post.md
```

正文可以使用标题、段落、粗体、斜体、链接、引用、列表、行内代码和代码块。

### 第二步：登记文章

在 `content/blogs.js` 的数组中增加：

```js
{
  title: "文章标题",
  date: "2026-08-05",
  category: "Database",
  tags: ["Tag A", "Tag B"],
  summary: "显示在首页卡片中的摘要。",
  file: "content/blogs/my-new-post.md"
}
```

运行 `npm run sync:content` 后刷新。文章按日期倒序排列；JavaScript 提供分类筛选和站内阅读，脚本不可用时「阅读」链接直接打开 Markdown 原文。

## 部署到 GitHub Pages

### 用户主页仓库

1. 创建名为 `你的用户名.github.io` 的公开仓库。
2. 把本目录内的全部文件放在仓库根目录并推送到 `main` 分支。
3. 打开仓库 `Settings → Pages`。
4. 在 `Build and deployment` 中选择 `Deploy from a branch`。
5. Branch 选择 `main`，目录选择 `/ (root)`，然后保存。

访问地址通常为：

```text
https://你的用户名.github.io/
```

### 普通项目仓库

同样选择 `Deploy from a branch`。访问地址通常为：

```text
https://你的用户名.github.io/仓库名/
```

代码中全部使用相对路径，因此两种部署方式都可正常工作。

## Swiss 设计与检查

正式站点采用 Swiss Editorial：12 栏非对称网格、左 4 / 右 8 对齐、16px / 1.65 正文、本地 Inter 和 JetBrains Mono、功能性信号红与直角组件。四个板块依次为关于、经历、写作、工具；身份事实仅在首页展示一次。字体、行距、间距和配色集中在 `assets/swiss-tokens.css`，检查基线位于 `design/swiss.json`。

首次安装本地检查工具：

```bash
npm ci
npx playwright install chromium
npm run lint
```

以后更新内容或前端资源后先运行 `npm run sync:content`，再运行 `npm run lint`，会同时检查源码与四个页面在 320–1440px（七档宽度） 下的实际渲染、文章弹窗和分类操作。检查还覆盖禁用 JS、数据加载失败和旧数据缓存，防止页面只剩标题。静态正文或资源版本过期也会报错；只检查源码可用 `npm run lint:static`。修改检查器后运行 `npm test` 和 `npm run test:browser`。

完整的字体 / 行距表、组件包调研、规则扩展方式和检查边界见 [DESIGN.md](DESIGN.md)。本地候选样式仍位于 Git 忽略的 `.local/style-atlas/`。

## 常见问题

### 页面能打开，但博客点击后读取失败

不要使用 `file://` 直接打开；请启动本地 HTTP 服务。部署到 GitHub Pages 后不会有这个问题。

### 修改后 GitHub Pages 没更新

确认 Pages 的发布分支为当前提交所在的分支，并等待 GitHub 完成静态发布。这个项目没有 workflow 文件，不需要 OAuth `workflow` scope。

### 想删除某个模块

可以先删除 `content/site.js` 中对应数组的全部条目。需要彻底删除模块时，再从 `index.html` 删除对应 `<section>` 和导航链接。

## License

你可以自由修改并作为自己的个人主页使用。示例个人信息、文章与链接请在公开部署前按实际情况检查和替换。

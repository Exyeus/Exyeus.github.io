(function () {
  "use strict";

  const site = window.SITE_DATA;
  const blogs = window.BLOG_DATA || [];
  const valid = site?.profile && Array.isArray(site.profile.directions) && Array.isArray(site.profile.links)
    && Array.isArray(site.about?.focus) && Array.isArray(site.about?.groups)
    && site.about.groups.every(group => Array.isArray(group.items))
    && Array.isArray(site.projects) && site.projects.every(project => Array.isArray(project.stack))
    && Array.isArray(site.resources)
    && (!document.querySelector("#blogList") || Array.isArray(window.BLOG_DATA));
  if (!valid) {
    console.warn("内容数据未加载或版本不匹配；保留 HTML 正文与原文链接。");
    return;
  }

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const templates = window.SITE_TEMPLATES;
  if (!templates) {
    console.warn("交互模板未加载；保留 HTML 正文与原文链接。");
    return;
  }
  const { escapeHtml, formatDate } = templates;

  function renderProfile() {
    const profile = site.profile;
    const brand = $("#brandName");
    if (brand) brand.textContent = profile.name;
    if (!$("#heroName")) return;
    $("#heroName").textContent = profile.name;
    $("#heroIdentity").textContent = profile.identity;
    $("#heroDirections").innerHTML = templates.directions(profile.directions);
    $("#heroActions").innerHTML = templates.links(profile.links);
  }

  function renderAbout() {
    if (!$("#focusList")) return;
    $("#focusList").innerHTML = templates.focus(site.about.focus);
    $("#interestGroups").innerHTML = templates.groups(site.about.groups);
  }

  function renderProjects() {
    if ($("#projectsList")) $("#projectsList").innerHTML = templates.projects(site.projects);
  }

  function renderResources() {
    if ($("#resourceList")) $("#resourceList").innerHTML = templates.resources(site.resources);
  }

  let currentCategory = "全部";
  let searchText = "";
  const customCategoryStorageKey = "tim-homepage-blog-custom-categories";

  function loadCustomCategories() {
    try {
      const value = JSON.parse(window.localStorage.getItem(customCategoryStorageKey) || "[]");
      return Array.isArray(value) ? value.filter(item => typeof item === "string" && item.trim()) : [];
    } catch {
      return [];
    }
  }

  let customCategories = loadCustomCategories();

  function saveCustomCategories() {
    try {
      window.localStorage.setItem(customCategoryStorageKey, JSON.stringify(customCategories));
    } catch {
      // 本地存储不可用时，当前页面内仍可使用新建的分区。
    }
  }

  function blogCategories() {
    const configured = Array.isArray(window.BLOG_SECTIONS) ? window.BLOG_SECTIONS : [];
    return ["全部", ...new Set([...configured, ...customCategories, ...blogs.map(blog => blog.category)].filter(Boolean))];
  }

  function renderBlogFilters() {
    if (!$("#blogFilters")) return;
    $("#blogFilters").innerHTML = blogCategories().map(category => {
      const custom = customCategories.includes(category);
      return `<span class="filter-pill-group"><button class="filter-pill${category === currentCategory ? " active" : ""}" type="button" data-category="${escapeHtml(category)}" aria-pressed="${category === currentCategory}">${escapeHtml(category)}</button>${custom ? `<button class="filter-delete" type="button" data-delete-category="${escapeHtml(category)}" aria-label="删除分区 ${escapeHtml(category)}">×</button>` : ""}</span>`;
    }).join("");
    $$(".filter-pill", $("#blogFilters")).forEach(button => {
      button.addEventListener("click", () => {
        currentCategory = button.dataset.category;
        renderBlogFilters();
        renderBlogs();
      });
    });
    $$(".filter-delete", $("#blogFilters")).forEach(button => {
      button.addEventListener("click", () => {
        const category = button.dataset.deleteCategory;
        customCategories = customCategories.filter(item => item !== category);
        saveCustomCategories();
        if (currentCategory === category) currentCategory = "全部";
        renderBlogFilters();
        renderBlogs();
      });
    });
  }

  function setupCategoryManagement() {
    const createButton = $("#categoryCreate");
    if (!createButton) return;
    createButton.addEventListener("click", () => {
      const category = window.prompt("新分区名称（例如：技术、想法、书摘）");
      const name = category && category.trim();
      if (!name || blogCategories().includes(name)) return;
      customCategories = [...customCategories, name];
      saveCustomCategories();
      currentCategory = name;
      renderBlogFilters();
      renderBlogs();
    });
  }

  function filteredBlogs() {
    const query = searchText.trim().toLowerCase();
    return blogs.filter(blog => {
      const matchesCategory = currentCategory === "全部" || blog.category === currentCategory;
      const haystack = [blog.title, blog.summary, blog.category, ...(blog.tags || [])].join(" ").toLowerCase();
      return matchesCategory && (!query || haystack.includes(query));
    }).sort((a, b) => b.date.localeCompare(a.date));
  }

  function renderBlogs() {
    if (!$("#blogList")) return;
    const items = filteredBlogs();
    $("#blogList").innerHTML = templates.blogs(items);
    $("#blogEmpty").hidden = items.length !== 0;
    $$(".blog-open").forEach(link => {
      const dialog = $("#articleDialog");
      if (!dialog || typeof dialog.showModal !== "function") return;
      link.setAttribute("aria-haspopup", "dialog");
      link.setAttribute("aria-controls", "articleDialog");
      link.addEventListener("click", event => {
        event.preventDefault();
        const card = link.closest(".blog-row");
        openArticle(card.dataset.file, card.dataset.title, card.dataset.date);
      });
    });
  }

  async function openArticle(file, title, date) {
    const dialog = $("#articleDialog");
    const content = $("#articleContent");
    content.innerHTML = `<h1>${escapeHtml(title)}</h1><p class="markdown-byline mono">${formatDate(date)}</p><p>正在读取文章…</p>`;
    dialog.showModal();
    document.body.classList.add("article-open");

    try {
      const response = await fetch(file, { cache: "no-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const markdown = await response.text();
      content.innerHTML = window.renderMarkdown(markdown);
      const firstHeading = $("h1", content);
      if (firstHeading) {
        firstHeading.insertAdjacentHTML("afterend", `<p class="markdown-byline mono">${formatDate(date)}</p>`);
      } else {
        content.insertAdjacentHTML("afterbegin", `<h1>${escapeHtml(title)}</h1><p class="markdown-byline mono">${formatDate(date)}</p>`);
      }
      content.scrollTop = 0;
    } catch (error) {
      const localHint = location.protocol === "file:"
        ? "你正在直接双击 index.html。浏览器会阻止读取 Markdown 文件，请在目录中运行 python3 -m http.server 8000，再访问 http://localhost:8000。"
        : "请检查文章文件路径以及文件是否已经提交到仓库。";
      content.innerHTML = `<h1>${escapeHtml(title)}</h1><p class="markdown-byline mono">${formatDate(date)}</p><p>文章读取失败。</p><blockquote><p>${localHint}</p></blockquote><p><code>${escapeHtml(error.message)}</code></p>`;
    }
  }

  function closeArticle() {
    const dialog = $("#articleDialog");
    if (dialog.open) dialog.close();
    document.body.classList.remove("article-open");
  }

  function setupDialog() {
    if (!$("#dialogClose")) return;
    $("#dialogClose").addEventListener("click", closeArticle);
    $("#articleDialog").addEventListener("click", event => {
      if (event.target === $("#articleDialog")) closeArticle();
    });
    $("#articleDialog").addEventListener("close", () => { document.body.classList.remove("article-open"); });
  }

  function setupSearch() {
    if (!$("#blogSearch")) return;
    $("#blogSearch").addEventListener("input", event => {
      searchText = event.target.value;
      renderBlogs();
    });
  }

  function setupSectionNavigation() {
    if (document.body.dataset.page !== "home") return;
    const sections = $$("main > .editorial-section");
    const links = $$(".primary-nav .nav-link");
    let pending = false;
    const update = () => {
      const threshold = Math.max($(".site-header").offsetHeight, parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)) + 2;
      let current = sections[0].id;
      for (const section of sections) if (section.getBoundingClientRect().top <= threshold) current = section.id;
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
        const target = sections.find(section => `#${section.id}` === location.hash);
        const rect = target && target.getBoundingClientRect();
        current = rect && rect.bottom > threshold && rect.top < window.innerHeight ? target.id : sections[sections.length - 1].id;
      }
      links.forEach(link => {
        const active = link.getAttribute("href") === `#${current}`;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "location"); else link.removeAttribute("aria-current");
      });
      pending = false;
    };
    const schedule = () => {
      if (!pending) { pending = true; requestAnimationFrame(update); }
    };
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", schedule);
    update();
  }

  function init() {
    renderProfile();
    renderAbout();
    renderProjects();
    renderResources();
    renderBlogFilters();
    renderBlogs();
    setupCategoryManagement();
    setupSearch();
    setupDialog();
    setupSectionNavigation();
    const toolbar = $("#blogToolbar");
    if (toolbar) toolbar.hidden = false;
    const slug = new URLSearchParams(location.search).get("post");
    const post = blogs.find(blog => blog.slug === slug);
    if (post && $("#articleDialog")) openArticle(post.file, post.title, post.date);
  }

  init();
})();

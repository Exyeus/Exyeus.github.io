/* Shared by the checked-in HTML snapshot and browser enhancements. */
(function () {
  "use strict";
  const escapeHtml = value => String(value ?? "").replace(/[&<>"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]);
  const number = index => String(index + 1).padStart(2, "0");
  const tags = items => items.map(item => `<li class="tag mono">${escapeHtml(item)}</li>`).join("");
  const formatDate = date => String(date).replaceAll("-", ".");
  const isExternal = url => /^https?:\/\//i.test(url);

  globalThis.SITE_TEMPLATES = {
    escapeHtml, formatDate,
    directions: items => items.map((direction, index) => `<li class="direction"><span class="direction-number mono" aria-hidden="true">${number(index)}</span><span class="direction-name">${escapeHtml(direction)}</span></li>`).join(""),
    links: items => items.map(link => `<a class="text-link" href="${escapeHtml(link.url)}"${isExternal(link.url) ? ' target="_blank" rel="noreferrer"' : ""}>${escapeHtml(link.label)} <span aria-hidden="true">↗</span></a>`).join(""),
    focus: items => items.map((item, index) => `<li class="focus-item"><span class="focus-number mono" aria-hidden="true">${number(index)}</span><p>${escapeHtml(item)}</p></li>`).join(""),
    groups: items => {
      const groupClasses = { tech: "tech-group", disciplines: "disciplines-group", life: "life-group" };
      return items.map(group => `<section class="interest-group ${groupClasses[group.key]}"><h4 class="interest-heading mono">${escapeHtml(group.title)}</h4><ul class="interest-items">${tags(group.items)}</ul></section>`).join("");
    },
    projects: items => items.map(item => `
      <article class="project-row"${item.id ? ` id="${escapeHtml(item.id)}"` : ""}>
        <div class="project-meta mono"><span class="project-period">${escapeHtml(item.period)}</span><span class="project-type">${escapeHtml(item.type)}</span></div>
        <div class="project-body">
          <h3>${escapeHtml(item.title)}</h3>
          ${item.subtitle ? `<p class="project-subtitle">${escapeHtml(item.subtitle)}</p>` : ""}
          ${item.description || item.result ? `<p class="project-description">${item.role ? `<span class="project-role">${escapeHtml(item.role)}</span> / ` : ""}${escapeHtml(item.description)}${item.result ? ` <strong class="project-result mono">${escapeHtml(item.result)}</strong>` : ""}</p>` : ""}
          ${item.stack.length ? `<ul class="project-stack">${tags(item.stack)}</ul>` : ""}
        </div>
        <span class="project-badge mono">${escapeHtml(item.badge)}</span>
      </article>
    `).join(""),
    resources: items => items.map(item => `<article class="resource-card">
      <p class="resource-type mono">${escapeHtml(item.type)}</p>
      <h3>${escapeHtml(item.title)}</h3>
      <p class="resource-description">${escapeHtml(item.description)}</p>
      <div class="resource-bottom">${item.url ? `<a class="resource-open" href="${escapeHtml(item.url)}" target="_blank" rel="noreferrer" aria-label="查看 ${escapeHtml(item.title)} 项目">查看项目 <span aria-hidden="true">↗</span></a>` : `<span class="project-badge mono">发布入口待补充</span>`}</div>
    </article>`).join(""),
    blogs: items => items.map(blog => `
      <article class="blog-row" data-file="${escapeHtml(blog.file)}" data-title="${escapeHtml(blog.title)}" data-date="${escapeHtml(blog.date)}">
        <time class="blog-date" datetime="${escapeHtml(blog.date)}">${formatDate(blog.date)}</time>
        <span class="blog-category mono">${escapeHtml(blog.category)}</span>
        <div class="blog-main"><h3>${escapeHtml(blog.title)}</h3><p class="blog-summary">${escapeHtml(blog.summary)}</p><ul class="blog-tags">${tags(blog.tags || [])}</ul></div>
        <a class="blog-open" href="${escapeHtml(blog.file)}" aria-label="阅读：${escapeHtml(blog.title)}">阅读 <span aria-hidden="true">↗</span></a>
      </article>
    `).join("")
  };
})();

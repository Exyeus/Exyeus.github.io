import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';
import { root, contract } from './lint-swiss.mjs';
import { readContent } from './sync-content.mjs';

// Runs in the page, with no Node dependencies, so regression tests can exercise it too.
export function auditRendered(rules) {
  const errors = [];
  const fail = (rule, message) => errors.push({rule,message});
  const label = node => node.id ? `#${node.id}` : `${node.tagName.toLowerCase()}${node.classList.length ? '.'+[...node.classList].join('.') : ''}`;
  const compactFont = text => text.toLowerCase().replace(/["'\s]/g, '');
  const visible = node => node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden';
  const near = (a,b) => Math.abs(a-b) < 0.025;
  const rootStyle = getComputedStyle(document.documentElement);
  for (const [name,value] of Object.entries(rules.tokens)) {
    if (rootStyle.getPropertyValue(name).trim().replace(/\s+/g,' ') !== value) fail('render/token', `${name} 的实际值偏离契约。`);
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) fail('render/overflow', `页面横向溢出：${document.documentElement.scrollWidth}px / ${innerWidth}px`);
  if (document.querySelector('style, [style]')) fail('render/inline', '渲染结果出现内联样式。');
  const sheets = [...document.styleSheets].map(sheet => sheet.href ? new URL(sheet.href).pathname.slice(1) : 'inline');
  if (JSON.stringify(sheets) !== JSON.stringify(rules.stylesheets)) fail('render/stylesheets', '渲染时加载了未登记的样式表。');
  const palette = Object.entries(rules.tokens).filter(([name]) => name.startsWith('--color-')).map(([,value]) => value);
  function rgb(value) {
    const hex = value.match(/^#([\da-f]{6})$/i);
    if (hex) return [0,2,4].map(i=>parseInt(hex[1].slice(i,i+2),16));
    const values = value.match(/[\d.]+/g)?.map(Number);
    return values?.slice(0,3);
  }
  const allowedColors = palette.map(rgb).filter(Boolean);
  function allowedColor(value) {
    if (value === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(value)) return true;
    const channels = rgb(value);
    return channels && allowedColors.some(color => color.every((n,i)=>near(n,channels[i])));
  }
  const families = [rules.tokens['--font-sans'],rules.tokens['--font-mono']].map(compactFont);
  for (const font of rules.fonts) if (![...document.fonts].some(face=>compactFont(face.family)===compactFont(font.family) && face.status==='loaded')) fail('render/font-load', `${font.family} 本地字体没有实际加载。`);
  for (const node of document.body.querySelectorAll('*')) {
    for (const name of node.classList) if (!rules.classes.includes(name)) fail('render/component', `${label(node)} 使用未登记组件。`);
    if (!visible(node)) continue;
    const style = getComputedStyle(node);
    for (const prop of ['borderTopLeftRadius','borderTopRightRadius','borderBottomLeftRadius','borderBottomRightRadius']) if (parseFloat(style[prop]) !== 0) fail('render/radius', `${label(node)} 必须直角。`);
    if (style.boxShadow !== 'none' || style.textShadow !== 'none' || /gradient\(/.test(style.backgroundImage)) fail('render/decoration', `${label(node)} 出现阴影或渐变。`);
    for (const prop of ['color','backgroundColor','borderTopColor','borderRightColor','borderBottomColor','borderLeftColor']) if (!allowedColor(style[prop])) fail('render/palette', `${label(node)} 的 ${prop}=${style[prop]} 不在调色板内。`);
    const hasText = [...node.childNodes].some(child => child.nodeType === Node.TEXT_NODE && child.textContent.trim());
    if (!hasText && !['INPUT','BUTTON'].includes(node.tagName)) continue;
    const family = compactFont(style.fontFamily);
    const isMono = !!node.closest(rules.monoSelector);
    if (family !== families[isMono ? 1 : 0]) fail('render/font', `${label(node)} 使用了契约之外的字体栈。`);
    if (isMono && !style.fontVariantNumeric.includes('tabular-nums')) fail('render/numeric', `${label(node)} 元信息需要等宽数字。`);
    const accent = rgb(rules.tokens['--color-accent']);
    if (rgb(style.color).every((value,i)=>near(value,accent[i])) && !node.closest(rules.accentSelector)) fail('render/accent', `${label(node)} 的红色不对应编号、交互或成果。`);
    const size = parseFloat(style.fontSize), leading = parseFloat(style.lineHeight) / size;
    const isDisplay = !!node.closest('.hero h1');
    if (!(rules.fontSizes.some(n=>near(n,size)) || (isDisplay && size >= rules.display.min && size <=rules.display.max))) fail('render/font-size', `${label(node)} 字号 ${size}px 不在层级中。`);
    if (!rules.leading.some(n=>near(n,leading))) fail('render/leading', `${label(node)} 行高 ${leading.toFixed(3)} 不在契约中。`);
    if (!rules.weights.includes(Number(style.fontWeight))) fail('render/weight', `${label(node)} 字重 ${style.fontWeight} 不在契约中。`);
    if (!node.closest('button, input') && (style.textAlign === 'justify' || style.textAlign === 'center')) fail('render/alignment', `${label(node)} 正文与标题保持左对齐。`);
    // Check contrast against the first opaque ancestor. Image text overlays are not used here.
    let ancestor = node, background;
    while (ancestor) {
      const color = getComputedStyle(ancestor).backgroundColor;
      if (/^rgb\(/.test(color)) { background = rgb(color); break; }
      ancestor = ancestor.parentElement;
    }
    if (background) {
      const luminance = channels => channels.map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
      const fg = luminance(rgb(style.color)), bg = luminance(background);
      const ratio = (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
      const min = size>=24 || (size>=18.66 && Number(style.fontWeight)>=700) ? 3 : 4.5;
      if (ratio < min) fail('render/contrast', `${label(node)} 对比度 ${ratio.toFixed(2)} 小于 ${min}。`);
    }
  }
  for (const role of rules.typography) for (const node of document.querySelectorAll(role.selector)) {
    if (!visible(node)) continue;
    const style = getComputedStyle(node), size = parseFloat(style.fontSize), expected = innerWidth <=768 && role.mobileSize ? role.mobileSize : role.size;
    if (!near(size,expected) || !near(parseFloat(style.lineHeight)/size,role.leading)) fail('render/type-role', `${label(node)} 应为 ${expected}px / ${role.leading}。`);
    if (compactFont(style.fontFamily) !== families[role.mono ? 1 : 0]) fail('render/type-role', `${label(node)} 的字体用途错误。`);
    if ((role.weight && Number(style.fontWeight)!==role.weight) || (role.tracking && Math.abs(parseFloat(style.letterSpacing)/size-role.tracking)>.001)) fail('render/type-role', `${label(node)} 标题字重 / 字距偏离契约。`);
  }
  const hero = document.querySelector('.hero');
  if (hero) {
    const style = getComputedStyle(hero.querySelector('h1'));
    const size = parseFloat(style.fontSize), expected = Math.max(rules.display.min,Math.min(rules.display.max,innerWidth*.1));
    if (!near(size,expected) || !near(parseFloat(style.lineHeight)/size,rules.display.leading) || Number(style.fontWeight)!==rules.display.weight || Math.abs(parseFloat(style.letterSpacing)/size-rules.display.tracking)>.001) fail('render/display', '主标识的展示字号、行高、字重或字距不符合契约。');
  }
  for (const grid of document.querySelectorAll('.hero, .editorial-section')) {
    const style = getComputedStyle(grid);
    const tracks = style.gridTemplateColumns.split(' ').map(parseFloat);
    const count = innerWidth>1024 ? 12 : 1;
    const trackWidth = (grid.clientWidth - parseFloat(style.columnGap) * (count-1)) / count;
    if (tracks.length !== count || tracks.some(width=>Math.abs(width-trackWidth)>.2)) fail('render/grid', `${label(grid)} 应为 ${count} 个等宽栏，当前栏宽 ${tracks.join(', ')}。`);
  }
  if (hero?.querySelector('img') || document.querySelector('.profile-facts')) fail('render/redundancy', '首页不保留头像或重复资料条。');
  if (hero && document.querySelectorAll('#heroIdentity').length !== 1) fail('render/identity', '身份事实应只呈现一次。');
  const navLinks = [...document.querySelectorAll('.primary-nav .nav-link')];
  if (navLinks.length !== rules.sections.length || navLinks.some((link,i)=>link.textContent.trim().replace(/\s+/g,' ')!==`${rules.sections[i].number} ${rules.sections[i].label}`)) fail('render/navigation', '导航编号、文字或顺序偏离内容顺序。');
  if (navLinks.filter(link=>link.hasAttribute('aria-current')).length !== 1) fail('render/navigation', '主导航需要唯一激活项。');
  if (hero) {
    const ids = [...document.querySelectorAll('main > .editorial-section')].map(node=>node.id);
    if (ids.join(',') !== rules.sections.map(section=>section.id).join(',')) fail('render/structure', '首页板块应依次为关于、经历、写作、工具。');
    const facts = document.querySelector('#heroIdentity')?.textContent;
    if (facts && document.querySelector('main').textContent.split(facts).length !== 2) fail('render/identity', '首页重复展示了身份事实。');
    for (const link of document.querySelectorAll('.hero-actions a')) if (!/^(https?:|mailto:)/.test(link.getAttribute('href'))) fail('render/actions', '首屏只保留外部连接。');
  }
  for (const phrase of rules.prohibitedCopy) if (document.querySelector('main')?.textContent.includes(phrase)) fail('render/copy', `移除口号：${phrase}`);
  if (innerWidth>1024) {
    const contents = [...document.querySelectorAll('.section-content, .hero-directions')];
    if (contents.some(node=>Math.abs(node.getBoundingClientRect().left-contents[0].getBoundingClientRect().left)>.5)) fail('render/baseline', '内容列应沿同一条垂直基线对齐。');
    for (const section of document.querySelectorAll('.editorial-section')) {
      if (getComputedStyle(section.querySelector('.section-heading')).gridColumn !== 'span 4' || getComputedStyle(section.querySelector('.section-content')).gridColumn !== '5 / span 8') fail('render/columns', '板块采用左 4 / 右 8 栏。');
    }
    for (const node of document.querySelectorAll('.project-description')) if (node.clientHeight > parseFloat(getComputedStyle(node).lineHeight) * 2 + .5) fail('render/density', `${label(node)} 桌面端经历说明应控制在两行内。`);
  }
  for (const node of document.querySelectorAll('.markdown-body, .hero-facts, .focus-item p, .project-description, .blog-summary, .resource-description')) {
    const max = parseFloat(getComputedStyle(node).maxWidth);
    if (visible(node) && (!Number.isFinite(max) || node.getBoundingClientRect().width > max + .5)) fail('render/measure', `${label(node)} 超出 64ch 阅读宽度。`);
  }
  return errors;
}

export async function createServer() {
  const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.md':'text/plain; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2'};
  const server = http.createServer(async (req,res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      const file = path.resolve(root, '.' + (pathname==='/' ? '/index.html' : pathname));
      const relative = path.relative(root,file);
      if (relative.startsWith('..') || relative.split(path.sep).some(part => part.startsWith('.') || part === 'node_modules')) { res.writeHead(403); res.end(); return; }
      const data = await fs.readFile(file);
      res.writeHead(200, {'content-type':types[path.extname(file)] || 'application/octet-stream'}); res.end(data);
    } catch { res.writeHead(404); res.end('Not found'); }
  });
  await new Promise((resolve,reject) => { server.once('error',reject); server.listen(0,'127.0.0.1',resolve); });
  return {server,url:`http://127.0.0.1:${server.address().port}`};
}

export async function checkContentFallbacks(browser,url,pages=contract.pages) {
  const {site,blogs} = await readContent();
  const errors = [];
  const legacy = 'window.SITE_DATA = {profile:{name:"T_IM",facts:[],tags:[],actions:[]},about:[],projects:[],resources:[]};';
  for (const scenario of ['no-js','missing-data','legacy-data']) {
    const context = await browser.newContext({javaScriptEnabled:scenario!=='no-js'});
    try {
      if (scenario==='missing-data') await context.route('**/content/site.js*',route=>route.abort());
      if (scenario==='legacy-data') await context.route('**/content/site.js*',route=>route.fulfill({status:200,contentType:'application/javascript',body:legacy}));
      const page = await context.newPage();
      const faults = [];
      page.on('pageerror',error=>faults.push(error.message));
      for (const file of pages) for (const width of [390,1440]) {
        await page.setViewportSize({width,height:1000});
        await page.goto(`${url}/${file}`,{waitUntil:'networkidle'});
        await page.evaluate(()=>document.fonts.ready);
        const label = `${file}@${width}/${scenario}`;
        for (const [container,selector,count] of [['#projectsList','.project-row',site.projects.length],['#resourceList','.resource-card',site.resources.length],['#blogList','.blog-row',blogs.length],['#focusList','.focus-item',site.about.focus.length]]) {
          if (await page.locator(container).count() && await page.locator(selector).count()!==count) errors.push({file:label,line:1,rule:'content/fallback',message:`脚本不可用时 ${container} 的正文丢失。`});
        }
        if (await page.locator('#heroIdentity').count() && await page.locator('#heroIdentity').textContent()!==site.profile.identity) errors.push({file:label,line:1,rule:'content/fallback',message:'身份事实在脚本故障时丢失。'});
        for (const link of await page.locator('.blog-open').all()) {
          const href = await link.getAttribute('href');
          if (!blogs.some(blog=>blog.file===href)) errors.push({file:label,line:1,rule:'content/fallback',message:'文章缺少无需脚本的原文链接。'});
        }
        errors.push(...(await page.evaluate(auditRendered,contract)).map(error=>({file:label,line:1,...error})));
      }
      errors.push(...faults.map(message=>({file:scenario,line:1,rule:'content/fallback',message})));
      console.log(`Swiss 正文容错检查：${scenario}，${pages.length} 页 × 2 个宽度`);
    } finally { await context.close(); }
  }
  return errors;
}

export async function runBrowser(pages = contract.pages) {
  let browser;
  try { browser = await chromium.launch({headless:true,...(process.env.SWISS_LINT_BROWSER_EXECUTABLE ? {executablePath:process.env.SWISS_LINT_BROWSER_EXECUTABLE} : {})}); }
  catch (error) { throw new Error(`无法启动 Chromium。先执行 npx playwright install chromium（Linux 缺系统库时使用 --with-deps）。\n${error.message}`); }
  let local;
  const errors = [];
  const report = (file, found) => errors.push(...found.map(error => ({file,line:1,...error})));
  const check = async (page, label) => report(label, await page.evaluate(auditRendered,contract));
  try {
    local = await createServer();
    for (const file of pages) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.emulateMedia({reducedMotion:'reduce'});
      const faults = [];
      page.on('pageerror',error=>faults.push(error.message));
      page.on('response',response=>{if(response.status()>=400) faults.push(`HTTP ${response.status()} ${response.url()}`);});
      page.on('requestfailed',request=>faults.push(request.failure()?.errorText + ' ' + request.url()));
      for (const width of contract.viewports) {
        await page.setViewportSize({width,height:1000});
        await page.goto(`${local.url}/${file}`,{waitUntil:'networkidle'});
        await page.evaluate(()=>document.fonts.ready);
        const expected = await page.evaluate(() => ({
          projects: (window.SITE_DATA.projects || []).length,
          resources: (window.SITE_DATA.resources || []).length,
          blogs: (window.BLOG_DATA || []).length
        }));
        for (const [container, selector, count] of [['#projectsList','.project-row',expected.projects],['#resourceList','.resource-card',expected.resources],['#blogList','.blog-row',expected.blogs]]) {
          if (await page.locator(container).count() && await page.locator(selector).count() !== count) report(`${file}@${width}`,[{rule:'render/content',message:`${container} 未完整渲染内容。`}]);
        }
        await check(page,`${file}@${width}`);
        const cards = page.locator('.blog-row');
        for (let i=0;i<await cards.count();i++) {
          await cards.nth(i).locator('.blog-open').press('Enter');
          await page.waitForFunction(()=>!document.querySelector('#articleContent').textContent.includes('正在读取文章'));
          if (await page.locator('#articleContent').textContent().then(text=>text.includes('文章读取失败'))) report(file,[{rule:'article/load',message:'文章读取失败。'}]);
          await check(page,`${file}@${width}/article-${i}`);
          await page.keyboard.press('Escape');
          await page.waitForFunction(()=>!document.querySelector('#articleDialog').open && !document.body.classList.contains('article-open'));
        }
        if (width===1440 && await page.locator('#blogSearch').count()) {
          await page.locator('#blogSearch').fill('__swiss_no_matching_article__');
          if (!await page.locator('#blogEmpty').isVisible() || await cards.count()) report(file,[{rule:'interaction/search',message:'搜索空状态失效。'}]);
          await check(page,`${file}/empty`);
          await page.locator('#blogSearch').fill('');
          for (const category of await page.locator('[data-category]').evaluateAll(nodes=>nodes.map(node=>node.dataset.category))) {
            await page.getByRole('button',{name:category,exact:true}).click();
            const expected = await page.evaluate(category => window.BLOG_DATA.filter(blog=>category==='全部' || blog.category===category).length,category);
            if (await cards.count() !== expected) report(file,[{rule:'interaction/filter',message:`分类 ${category} 的文章数量错误。`}]);
            await check(page,`${file}/filter-${category}`);
          }
          await page.locator('[data-category="全部"]').click();
          page.once('dialog',dialog=>dialog.accept('Swiss lint 临时分区'));
          await page.locator('#categoryCreate').click();
          await page.locator('[data-category="Swiss lint 临时分区"]').waitFor();
          await check(page,`${file}/custom-category`);
          await page.locator('[data-delete-category="Swiss lint 临时分区"]').click();
          if (await page.locator('[data-category="Swiss lint 临时分区"]').count()) report(file,[{rule:'interaction/category',message:'删除自建分区失效。'}]);
        }
        if (file==='index.html' && [390,1440].includes(width)) {
          for (const section of contract.sections) {
            await page.locator(`.nav-link[href="#${section.id}"]`).click();
            await page.waitForFunction(id => document.querySelector(`.nav-link[href="#${id}"]`).getAttribute('aria-current')==='location',section.id);
            const inView = await page.locator(`#${section.id}`).evaluate(node=> {
              const rect = node.getBoundingClientRect();
              return rect.bottom>document.querySelector('.site-header').getBoundingClientRect().bottom && rect.top<innerHeight;
            });
            if (!inView) report(file,[{rule:'interaction/anchor',message:`${section.id} 锚点未进入可见区域。`}]);
          }
        }
        if (process.env.SWISS_LINT_SCREENSHOTS && [390,1440].includes(width)) {
          const dir = path.join(root,'.cache/swiss-lint'); await fs.mkdir(dir,{recursive:true});
          await page.evaluate(()=> { document.activeElement?.blur(); window.scrollTo({top:0,behavior:'instant'}); });
          await page.mouse.move(0,0);
          await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
          await page.screenshot({path:path.join(dir,`${file.replace('.html','')}-${width}.png`),fullPage:true});
        }
      }
      report(file,[...new Set(faults)].map(message=>({rule:'browser/runtime',message})));
      await context.close();
      console.log(`Swiss 浏览器检查：${file}，${contract.viewports.length} 个宽度及交互状态`);
    }
    errors.push(...await checkContentFallbacks(browser,local.url,pages));
  } finally {
    await browser.close();
    if (local) await new Promise(resolve=>local.server.close(resolve));
  }
  return errors;
}

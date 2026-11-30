import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';
import valueParser from 'postcss-value-parser';
import { parse as parseHTML, parseFragment } from 'parse5';
import { parse as parseJS } from 'acorn';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const contract = JSON.parse(await fs.readFile(path.join(root, 'design/swiss.json'), 'utf8'));
const normalize = value => value.trim().replace(/\s+/g, ' ');
const issue = (file, node, rule, message) => ({ file, line: node?.source?.start?.line || node?.sourceCodeLocation?.startLine || node?.loc?.start?.line || 1, rule, message });

export function lintCSS(source, file = 'assets/styles.css', rules = contract) {
  const errors = [];
  const fail = (node, rule, message) => errors.push(issue(file, node, rule, message));
  let tree;
  try { tree = postcss.parse(source, { from: file }); }
  catch (error) { return [issue(file, error, 'css/parse', error.reason)]; }
  if (file === rules.fontStylesheet) {
    const faces = [];
    for (const node of tree.nodes) {
      if (node.type === 'comment') continue;
      if (node.type !== 'atrule' || node.name !== 'font-face' || node.params) {
        fail(node, 'fonts/scope', '字体文件只允许已登记的本地 @font-face。');
        continue;
      }
      const face = {};
      for (const decl of node.nodes) {
        if (decl.type !== 'decl' || decl.important || decl.prop in face) fail(decl, 'fonts/declaration', '字体声明含重复、非声明或 !important。');
        if (decl.type === 'decl') face[decl.prop] = normalize(decl.value);
      }
      faces.push(face);
    }
    const ordered = entries => JSON.stringify(entries.map(entry=>Object.entries(entry).sort()));
    if (ordered(faces) !== ordered(rules.fontFaces)) fail(tree, 'fonts/contract', '字体来源、字重或加载方式偏离本地字体契约。');
    return errors;
  }
  const tokenFile = file === rules.stylesheets[0];
  if (!rules.stylesheets.includes(file)) fail(tree, 'css/file', '样式表必须在 design/swiss.json 中登记。');
  const foundTokens = new Map();
  tree.walkAtRules(at => {
    if (at.name !== 'media' || !rules.media.includes(normalize(at.params))) fail(at, 'css/at-rule', `未登记的 @${at.name} ${at.params}；禁止外部样式和字体。`);
  });
  tree.walkRules(rule => {
    if (tokenFile && (rule.selector !== ':root' || rule.parent.type !== 'root')) fail(rule, 'tokens/scope', 'Token 只能在顶层 :root 定义。');
    if (!tokenFile) {
      try {
        selectorParser(selectors => selectors.walkClasses(node => {
          if (!rules.classes.includes(node.value)) fail(rule, 'component/class', `未登记组件 .${node.value}`);
        })).processSync(rule.selector);
      } catch (error) { fail(rule, 'css/selector', error.message); }
    }
    if (rule.parent.type === 'rule') fail(rule, 'css/nesting', '使用平铺选择器，避免嵌套绕过组件检查。');
  });
  tree.walkDecls(decl => {
    const prop = decl.prop.toLowerCase();
    const value = normalize(decl.value);
    if (decl.important && !(decl.parent.selector === '[hidden]' && prop === 'display' && value === 'none')) fail(decl, 'css/important', '只允许 [hidden] 的 display: none 使用 !important。');
    if (tokenFile && prop === 'color-scheme' && value === 'light' && !decl.important) return;
    if (prop.startsWith('--')) {
      if (!tokenFile) fail(decl, 'tokens/override', `只能在 ${rules.stylesheets[0]} 定义 ${prop}`);
      if (foundTokens.has(prop)) fail(decl, 'tokens/duplicate', `重复 Token ${prop}`);
      foundTokens.set(prop, value);
      if (rules.tokens[prop] !== value) fail(decl, 'tokens/value', `${prop} 必须为 ${rules.tokens[prop] ?? '已登记的 Token'}。`);
      return;
    }
    if (tokenFile) fail(decl, 'tokens/property', 'Token 文件不能混入组件声明。');
    if (!rules.declarations[prop]?.includes(value)) fail(decl, 'css/value', `${prop}: ${value} 不在 Swiss 契约中；请使用已登记 Token / 声明。`);
    valueParser(decl.value).walk(node => {
      if (node.type !== 'function' || node.value !== 'var') return;
      const name = node.nodes[0]?.value;
      if (!(name in rules.tokens)) fail(decl, 'tokens/unknown', `未知 Token ${name}`);
      if (node.nodes.some(child => child.type === 'div' && child.value === ',')) fail(decl, 'tokens/fallback', '不允许 var() fallback 绕过设计 Token。');
    });
    if (prop === 'font-family' && value.includes('--font-mono') && decl.parent.selector.split(',').some(selector=>!/\b(time|code|pre|kbd|samp)\b|\.mono\b/.test(selector))) fail(decl, 'type/mono', '等宽字体只用于 .mono 元信息与代码元素。');
    if (value.includes('var(--color-accent)') && !prop.includes('outline')) {
      const anchors = rules.accentSelector.split(',').map(selector=>selector.trim());
      if (decl.parent.selector.split(',').some(selector=>!anchors.some(anchor=>selector.includes(anchor)))) fail(decl, 'color/accent', '红色只用于已登记的编号、交互与成果。');
    }
  });
  if (tokenFile) for (const name of Object.keys(rules.tokens)) {
    if (!foundTokens.has(name)) fail(tree, 'tokens/missing', `缺少 Token ${name}`);
  }
  return errors;
}

function visitHTML(node, fn) {
  fn(node);
  for (const child of node.childNodes || []) visitHTML(child, fn);
  if (node.content) visitHTML(node.content, fn);
}

export function lintHTML(source, file = 'index.html', { fragment = false, rules = contract } = {}) {
  const errors = [];
  const tree = fragment ? parseFragment(source, {sourceCodeLocationInfo:true}) : parseHTML(source, {sourceCodeLocationInfo:true});
  const nodes = [];
  visitHTML(tree, node => { if (node.tagName) nodes.push(node); });
  const attrs = node => Object.fromEntries((node.attrs || []).map(attr => [attr.name,attr.value]));
  const fail = (node, rule, message) => errors.push(issue(file, node, rule, message));
  const ids = new Set();
  for (const node of nodes) {
    const a = attrs(node);
    if ('style' in a || node.tagName === 'style') fail(node, 'html/style', '禁止内联样式；在登记的 CSS 中使用 Token。');
    if (a.class) for (const name of a.class.split(/\s+/).filter(Boolean)) {
      // Template holes are checked after rendering; literal classes are checked here.
      if (fragment && name.includes('SWISS_DYNAMIC')) continue;
      if (!rules.classes.includes(name)) fail(node, 'component/class', `未登记组件 .${name}`);
    }
    if (a.id && !fragment) {
      if (ids.has(a.id)) fail(node, 'html/id', `重复 id ${a.id}`);
      ids.add(a.id);
    }
    if (node.tagName === 'script' && !a.src && !fragment) fail(node, 'html/script', '脚本放在本地 JS 文件中。');
    if (node.tagName === 'script' && a.src && /^(?:[a-z]+:|\/\/)/i.test(a.src)) fail(node, 'html/script', '不加载远程脚本；正式站点使用本地原生 JS。');
    if (node.tagName === 'link' && a.rel === 'stylesheet' && !rules.stylesheets.includes(a.href?.split(/[?#]/)[0])) fail(node, 'html/stylesheet', `未登记样式表 ${a.href}`);
  }
  if (!fragment) {
    const count = tag => nodes.filter(node => node.tagName === tag).length;
    const body = nodes.find(node => node.tagName === 'body');
    if (attrs(body || {})['data-design-system'] !== 'swiss') fail(body, 'html/system', 'body 需要 data-design-system="swiss"。');
    for (const tag of ['h1','main','nav']) if (count(tag) !== 1) fail(tree, 'html/landmark', `页面需要恰好一个 ${tag}。`);
    if (nodes.filter(node => ['page','location'].includes(attrs(node)['aria-current'])).length !== 1) fail(tree, 'html/navigation', '主导航需要唯一 aria-current="page" 或 "location"。');
    const sheets = nodes.filter(node => node.tagName === 'link' && attrs(node).rel === 'stylesheet').map(node => attrs(node).href?.split(/[?#]/)[0]);
    if (JSON.stringify(sheets) !== JSON.stringify(rules.stylesheets)) fail(tree, 'html/stylesheets', `按顺序加载 ${rules.stylesheets.join('、')}。`);
    if (!nodes.some(node => attrs(node).class?.split(/\s+/).includes('skip-link'))) fail(tree, 'html/skip', '需要跳到主要内容的链接。');
    const text = node => (node.childNodes || []).map(child=>child.nodeName==='#text' ? child.value : text(child)).join('');
    const nav = nodes.find(node=>node.tagName==='nav');
    const links = (nav?.childNodes || []).filter(node=>node.tagName==='a');
    if (links.length !== rules.sections.length || links.some((link,index)=> {
      const section = rules.sections[index];
      return normalize(text(link)) !== `${section.number} ${section.label}` || ![`#${section.id}`,`index.html#${section.id}`].includes(attrs(link).href);
    })) fail(nav, 'html/nav-order', '导航应依次为 01 关于、02 经历、03 写作、04 工具，并指向相应锚点。');
    const main = nodes.find(node=>node.tagName==='main');
    for (const phrase of rules.prohibitedCopy) if (text(main || {}).includes(phrase)) fail(main, 'copy/redundancy', `移除口号：${phrase}`);
  }
  return errors;
}

export function lintJS(source, file = 'assets/app.js', rules = contract) {
  const errors = [];
  let tree;
  try { tree = parseJS(source, {ecmaVersion:'latest',sourceType:'script',locations:true}); }
  catch (error) { return [issue(file, error, 'js/parse', error.message)]; }
  const fail = (node, rule, message) => errors.push(issue(file, node, rule, message));
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'MemberExpression' && (node.computed ? node.property.value : node.property.name) === 'style') fail(node, 'js/style', '禁止 JS 修改 element.style，使用登记的 class。');
    if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression') {
      const method = node.callee.computed ? node.callee.property.value : node.callee.property.name;
      if (method === 'setAttribute' && ['style','class'].includes(node.arguments[0]?.value)) {
        if (node.arguments[0].value === 'style') fail(node, 'js/style', '禁止动态内联样式。');
        else if (typeof node.arguments[1]?.value === 'string') for (const name of node.arguments[1].value.split(/\s+/)) if (!rules.classes.includes(name)) fail(node, 'component/class', `未登记组件 .${name}`);
      }
      if (['insertRule','replaceSync','addRule','setProperty'].includes(method)) fail(node, 'js/css', '禁止动态注入 CSS。');
      if (['add','remove','toggle','replace'].includes(method) && node.callee.object.property?.name === 'classList') {
        for (const argument of node.arguments) if (typeof argument.value === 'string' && !rules.classes.includes(argument.value)) fail(node, 'component/class', `未登记组件 .${argument.value}`);
      }
    }
    let markup;
    if (node.type === 'Literal' && typeof node.value === 'string') markup = node.value;
    if (node.type === 'TemplateLiteral') markup = node.quasis.map(part => part.value.cooked || '').join(' SWISS_DYNAMIC ');
    if (markup && /<[a-z][\s\S]*>/i.test(markup)) for (const error of lintHTML(markup, file, {fragment:true,rules})) {
      errors.push({...error,line:node.loc.start.line});
    }
    for (const [key, child] of Object.entries(node)) {
      if (['loc','start','end'].includes(key)) continue;
      if (Array.isArray(child)) child.forEach(visit); else if (child && typeof child === 'object') visit(child);
    }
  }
  visit(tree);
  return errors;
}

export async function sourceFiles(directory = root, prefix = '') {
  const files = [];
  for (const entry of await fs.readdir(directory, {withFileTypes:true})) {
    if (entry.name.startsWith('.') || ['node_modules','scripts','design'].includes(entry.name)) continue;
    const relative = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) files.push(...await sourceFiles(path.join(directory,entry.name), relative));
    else if (/\.(html|css|js)$/.test(entry.name)) files.push(relative);
  }
  return files.sort();
}

export async function runStatic() {
  const errors = [];
  const files = await sourceFiles();
  for (const file of files) {
    const source = await fs.readFile(path.join(root,file),'utf8');
    errors.push(...(file.endsWith('.css') ? lintCSS(source,file) : file.endsWith('.html') ? lintHTML(source,file) : lintJS(source,file)));
    if (file.endsWith('.html')) {
      const tree = parseHTML(source);
      const refs = [];
      visitHTML(tree, node => {
        const attrs = Object.fromEntries((node.attrs || []).map(a => [a.name,a.value]));
        for (const key of ['src','href']) if (attrs[key] && !/^(?:[a-z]+:|#|\/\/)/i.test(attrs[key])) refs.push(attrs[key].split(/[?#]/)[0]);
      });
      for (const ref of refs) try { await fs.access(path.resolve(root,path.dirname(file),ref)); }
      catch { errors.push(issue(file,null,'html/reference',`本地资源不存在：${ref}`)); }
    }
  }
  for (const file of [...contract.pages,...contract.stylesheets]) if (!files.includes(file)) errors.push(issue(file,null,'file/missing','缺少已登记页面或样式表。'));
  for (const font of contract.fonts) {
    try {
      const data = await fs.readFile(path.join(root,font.file));
      if (data.subarray(0,4).toString() !== 'wOF2') errors.push(issue(font.file,null,'fonts/binary','字体不是有效 WOFF2 文件。'));
      await fs.access(path.join(root,font.license));
    } catch { errors.push(issue(font.file,null,'fonts/missing','缺少字体文件或对应许可。')); }
  }
  try {
    const {syncPages} = await import('./sync-content.mjs');
    for (const file of await syncPages({check:true})) errors.push(issue(file,null,'content/snapshot','静态正文或资源版本过期；运行 npm run sync:content。'));
  } catch (error) { errors.push(issue('content/site.js',null,'content/snapshot',error.message)); }
  return {errors,files};
}

export async function main(args = process.argv.slice(2)) {
  if (args.some(arg => !['--static','--browser'].includes(arg)) || args.length > 1) throw new Error('用法：npm run lint [-- --static | --browser]');
  const errors = [];
  let files;
  if (!args.includes('--browser')) {
    const result = await runStatic(); files = result.files; errors.push(...result.errors);
    console.log(`Swiss 源码检查：${result.files.length} 个文件，${result.errors.length} 个问题`);
  }
  if (!args.includes('--static') && !errors.length) {
    const {runBrowser} = await import('./swiss-browser.mjs');
    errors.push(...await runBrowser((files || await sourceFiles()).filter(file => file.endsWith('.html'))));
  }
  for (const error of errors) console.error(`${error.file}:${error.line} [${error.rule}] ${error.message}`);
  if (errors.length) process.exitCode = 1;
  else console.log('Swiss lint 通过。');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.message); process.exitCode = 1; });

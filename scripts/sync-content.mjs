import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { parse as parseJS } from 'acorn';
import { parse, parseFragment, serialize } from 'parse5';
import '../assets/templates.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const templates = globalThis.SITE_TEMPLATES;
export const pages = ['index.html','projects.html','blogs.html','resources.html','article.html'];

function literal(node) {
  if (node.type === 'Literal') return node.value;
  if (node.type === 'ArrayExpression') return node.elements.map(literal);
  if (node.type === 'ObjectExpression') return Object.fromEntries(node.properties.map(property=> {
    if (property.type !== 'Property' || property.computed || property.method || property.kind !== 'init') throw new Error('内容配置只支持普通对象属性。');
    return [property.key.name ?? property.key.value,literal(property.value)];
  }));
  throw new Error(`内容配置只支持字面值、数组与对象；不执行 ${node.type}。`);
}
export function readAssignments(source) {
  const result = {};
  const tree = parseJS(source,{ecmaVersion:'latest',sourceType:'script'});
  for (const node of tree.body) {
    const value = node.expression;
    if (node.type !== 'ExpressionStatement' || value?.type !== 'AssignmentExpression' || value.operator !== '=' || value.left.object?.name !== 'window' || value.left.computed) throw new Error('内容文件只支持 window.NAME = 对象 / 数组。');
    result[value.left.property.name] = literal(value.right);
  }
  return result;
}
export async function readContent() {
  const site = readAssignments(await fs.readFile(path.join(root,'content/site.js'),'utf8')).SITE_DATA;
  const blogs = readAssignments(await fs.readFile(path.join(root,'content/blogs.js'),'utf8')).BLOG_DATA;
  return {site,blogs:[...blogs].sort((a,b)=>b.date.localeCompare(a.date))};
}
function walk(node, fn) {
  fn(node);
  for (const child of node.childNodes || []) walk(child,fn);
}
const attribute = (node,name) => node.attrs?.find(attr=>attr.name===name);
const canonical = file => file.split(/[?#]/)[0];
export async function synchronizedPage(source,{site,blogs}) {
  const tree = parse(source.trimEnd());
  const nodes = [];
  walk(tree,node=>nodes.push(node));
  const byId = id => nodes.find(node=>attribute(node,'id')?.value===id);
  const content = {
    brandName:templates.escapeHtml(site.profile.name), heroName:templates.escapeHtml(site.profile.name),
    heroIdentity:templates.escapeHtml(site.profile.identity), heroDirections:templates.directions(site.profile.directions), heroActions:templates.links(site.profile.links),
    focusList:templates.focus(site.about.focus),interestGroups:templates.groups(site.about.groups),
    projectsList:templates.projects(site.projects),resourceList:templates.resources(site.resources),blogList:templates.blogs(blogs)
  };
  for (const [id,markup] of Object.entries(content)) {
    const node = byId(id);
    if (!node) continue;
    node.childNodes = parseFragment(node,markup).childNodes;
    for (const child of node.childNodes) child.parentNode = node;
  }
  // All local data, template, app and CSS references use the bytes they depend on.
  // Updating a schema or a script cannot reuse an unversioned cached data response.
  for (const node of nodes) {
    let attr;
    if (node.tagName==='script') attr = attribute(node,'src');
    if (node.tagName==='link' && attribute(node,'rel')?.value==='stylesheet') attr = attribute(node,'href');
    if (!attr) continue;
    const asset = canonical(attr.value);
    if (/^(?:[a-z]+:|\/\/)/i.test(asset)) throw new Error(`不允许远程脚本或样式：${asset}`);
    const data = await fs.readFile(path.join(root,asset));
    attr.value = `${asset}?v=${createHash('sha256').update(data).digest('hex').slice(0,12)}`;
  }
  return serialize(tree).replace(/^[\t ]+$/gm,'')+'\n';
}
export async function syncPages({check=false} = {}) {
  const data = await readContent();
  const stale = [];
  for (const file of pages) {
    const location = path.join(root,file);
    const source = await fs.readFile(location,'utf8');
    const expected = await synchronizedPage(source,data);
    if (source === expected) continue;
    stale.push(file);
    if (!check) await fs.writeFile(location,expected);
  }
  return stale;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  try {
    const stale = await syncPages({check});
    if (check && stale.length) { console.error(`${stale.join('、')} 静态正文或资源版本过期；运行 npm run sync:content。`); process.exitCode=1; }
    else console.log(check ? '静态正文与内容源一致。' : `已同步 ${stale.length} 个页面的静态正文与资源版本。`);
  } catch(error) { console.error(error.message); process.exitCode=1; }
}

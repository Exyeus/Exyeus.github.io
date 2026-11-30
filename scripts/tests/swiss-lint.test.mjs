import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { contract, root, lintCSS, lintHTML, lintJS, runStatic } from '../lint-swiss.mjs';

const has = (errors,rule) => errors.some(error=>error.rule===rule);
test('current site satisfies the static contract', async()=>assert.deepEqual((await runStatic()).errors,[]));
test('valid tokens and code typography are accepted',()=> {
  assert.deepEqual(lintCSS('.markdown-body code { font-family: var(--font-mono); font-size: var(--text-small); line-height: var(--leading-body); }'),[]);
});
for (const [name,css,rule] of [
  ['unapproved font','body { font-family: Georgia, serif; }','css/value'],
  ['unapproved leading','body { line-height: 1.3; }','css/value'],
  ['unapproved spacing','.hero { gap: 17px; }','css/value'],
  ['unapproved color','.hero { color: blue; }','css/value'],
  ['rounded corners','.blog-row { border-radius: 8px; }','css/value'],
  ['logical radius bypass','.blog-row { border-start-start-radius: 8px; }','css/value'],
  ['gradient','.hero { background: linear-gradient(red, blue); }','css/value'],
  ['shadow','.hero { box-shadow: 0 1px 5px #000; }','css/value'],
  ['unknown component','.new-card { display: grid; }','component/class'],
  ['token override','body { --font-sans: Georgia; }','tokens/override'],
  ['unknown token','body { color: var(--brand-blue); }','tokens/unknown'],
  ['token fallback','body { color: var(--color-text, red); }','tokens/fallback'],
  ['monospace outside metadata/code','body { font-family: var(--font-mono); }','type/mono'],
  ['remote import','@import url(https://example.com/theme.css);','css/at-rule'],
  ['new media query','@media (min-width: 1px) { body { color: inherit; } }','css/at-rule'],
  ['important bypass','body { color: inherit !important; }','css/important']
]) test(`CSS rejects ${name}`,()=>assert.ok(has(lintCSS(css),rule)));
test('token snapshot detects drift instead of trusting current CSS',async()=> {
  const source = await fs.readFile(`${root}/assets/swiss-tokens.css`,'utf8');
  assert.ok(has(lintCSS(source.replace('--leading-body: 1.65','--leading-body: 1.2'),'assets/swiss-tokens.css'),'tokens/value'));
  assert.ok(has(lintCSS(source.replace('--radius: 0','--radius: 12px'),'assets/swiss-tokens.css'),'tokens/value'));
  assert.equal(contract.tokens['--leading-body'],'1.65');
});
test('unregistered stylesheets fail even if their values are valid',()=>assert.ok(has(lintCSS('body { color: inherit; }','assets/extra.css'),'css/file')));
test('tokens cannot use important to bypass the cascade',async()=> {
  const source = await fs.readFile(`${root}/assets/swiss-tokens.css`,'utf8');
  assert.ok(has(lintCSS(source.replace('--radius: 0;','--radius: 0 !important;'),'assets/swiss-tokens.css'),'css/important'));
});
for (const [html,rule] of [
  ['<p style="color:red">text</p>','html/style'],
  ['<style>body { color:red }</style>','html/style'],
  ['<div class="invented-component"></div>','component/class'],
  ['<link rel="stylesheet" href="https://example.com/a.css">','html/stylesheet']
]) test(`HTML rejects ${html.slice(0,35)}`,()=>assert.ok(has(lintHTML(html,'fixture.html',{fragment:true}),rule)));
for (const [js,rule] of [
  ['element.style.borderRadius = "12px";','js/style'],
  ['element["style"].color = "blue";','js/style'],
  ['element.setAttribute("style", "color: blue");','js/style'],
  ['sheet.insertRule("body {color:red}");','js/css'],
  ['element.innerHTML = `<div class="new-widget">text</div>`;','component/class'],
  ['element.innerHTML = `<p style="color:red">${value}</p>`;','html/style'],
  ['element.classList.add("rounded-widget");','component/class']
]) test(`JS rejects ${js.slice(0,38)}`,()=>assert.ok(has(lintJS(js),rule)));
test('dynamic template and class states accept registered components',()=>assert.deepEqual(lintJS('element.innerHTML = `<a class="nav-link${selected ? " active" : ""}">${label}</a>`; element.classList.add("article-open");'),[]));

test('registered mono metadata and tabular figures are accepted',()=>assert.deepEqual(lintCSS('.mono { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }'),[]));
test('red is limited to functional anchors',()=> {
  assert.ok(has(lintCSS('.hero-facts { color: var(--color-accent); }'),'color/accent'));
  assert.deepEqual(lintCSS('.project-result { color: var(--color-accent); }'),[]);
});
test('only the exact self-hosted font faces are accepted',async()=> {
  const source = await fs.readFile(`${root}/assets/fonts.css`,'utf8');
  assert.deepEqual(lintCSS(source,'assets/fonts.css'),[]);
  assert.ok(has(lintCSS(source.replace('fonts/InterVariable.woff2','https://example.com/inter.woff2'),'assets/fonts.css'),'fonts/contract'));
  assert.ok(has(lintCSS('@font-face { font-family: "Inter"; }'),'css/at-rule'));
});
test('navigation order and prohibited template copy are checked',async()=> {
  const source = await fs.readFile(`${root}/index.html`,'utf8');
  assert.ok(has(lintHTML(source.replace(' 关于</a>',' 工具</a>')),'html/nav-order'));
  assert.ok(has(lintHTML(source.replace('id="heroIdentity">','id="heroIdentity">构建系统，理解人。')),'copy/redundancy'));
});
test('v2 contract reflects the requested editorial foundation',()=> {
  assert.equal(contract.tokens['--color-bg'],'#f6f5f1');
  assert.equal(contract.tokens['--color-text'],'#111111');
  assert.equal(contract.tokens['--color-accent'],'#d92323');
  assert.equal(contract.tokens['--line-strong'],'1.5px');
  assert.equal(contract.tokens['--reading-width'],'64ch');
  assert.deepEqual(contract.sections.map(section=>section.id),['about','projects','writing','tools']);
});

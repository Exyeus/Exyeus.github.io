import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {root} from '../lint-swiss.mjs';
import {readAssignments,readContent,synchronizedPage,syncPages} from '../sync-content.mjs';

test('static content is current and repeated syncing does not rewrite pages',async()=> {
  assert.deepEqual(await syncPages({check:true}),[]);
  const source = await fs.readFile(`${root}/index.html`,'utf8');
  const data = await readContent();
  assert.equal(await synchronizedPage(source,data),source);
  assert.equal(await synchronizedPage(await synchronizedPage(source,data),data),source);
});
test('empty body containers are restored from the content source',async()=> {
  const data = await readContent();
  const result = await synchronizedPage('<!doctype html><html><head></head><body><p id="heroIdentity"></p><div id="projectsList"></div><div id="blogList"></div><div id="resourceList"></div></body></html>',data);
  assert.ok(result.includes(data.site.profile.identity));
  for (const project of data.site.projects) assert.ok(result.includes(globalThis.SITE_TEMPLATES.escapeHtml(project.title)));
  assert.equal((result.match(/class="project-row"/g)||[]).length,data.site.projects.length);
  assert.ok(result.includes(`href="${data.blogs[0].file}"`));
});
test('static HTML safely escapes content while preserving the original data',async()=> {
  const data = structuredClone(await readContent());
  data.site.profile.identity = '<img src=x onerror=alert(1)>';
  const result = await synchronizedPage('<p id="heroIdentity"></p>',data);
  assert.ok(result.includes('&lt;img'));
  assert.ok(!result.includes('<img'));
  assert.equal(data.site.profile.identity,'<img src=x onerror=alert(1)>');
});
test('content parsing does not execute JavaScript',()=> {
  assert.deepEqual(readAssignments('window.VALUE = [{text:"中文", list:["a", "b"]}];'),{VALUE:[{text:'中文',list:['a','b']}]});
  assert.throws(()=>readAssignments('window.VALUE = process.exit();'),/不执行/);
});

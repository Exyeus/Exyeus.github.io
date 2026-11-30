import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { contract } from '../lint-swiss.mjs';
import { createServer, auditRendered } from '../swiss-browser.mjs';

test('computed-style audit detects drift after valid page renders',async()=> {
  const browser = await chromium.launch({headless:true,...(process.env.SWISS_LINT_BROWSER_EXECUTABLE ? {executablePath:process.env.SWISS_LINT_BROWSER_EXECUTABLE} : {})});
  let local;
  try {
    local = await createServer();
    const page = await browser.newPage({viewport:{width:1440,height:1000}});
    await page.goto(local.url,{waitUntil:'networkidle'});
    assert.deepEqual(await page.evaluate(auditRendered,contract),[]);
    for (const [css,rule] of [
      ['.hero-facts { font-family: Georgia !important; }','render/font'],
      ['.hero-facts { line-height: 1.2 !important; }','render/type-role'],
      ['.text-link { border-radius: 12px !important; }','render/radius'],
      ['.hero-facts { color: #aaa !important; }','render/contrast'],
      ['.hero { grid-template-columns: 1fr !important; }','render/grid'],
      [':root { --leading-body: 1.3; }','render/token'],
      ['.project-meta { font-family: var(--font-sans) !important; }','render/type-role'],
      ['.mono { font-variant-numeric: normal !important; }','render/numeric'],
      ['.hero-facts { color: #d92323 !important; }','render/accent'],
      ['.section-content { grid-column: 4 / span 9 !important; }','render/baseline'],
      ['.hero h1 { font-weight: 400 !important; line-height: 1.65 !important; }','render/display']
    ]) {
      const injected = await page.addStyleTag({content:css});
      const errors = await page.evaluate(auditRendered,contract);
      assert.ok(errors.some(error=>error.rule===rule),`${rule} must detect ${css}`);
      await injected.evaluate(node=>node.remove());
    }
  } finally {
    await browser.close();
    if (local) await new Promise(resolve=>local.server.close(resolve));
  }
});

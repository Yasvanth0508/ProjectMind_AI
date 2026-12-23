import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

test('workspace recovery and confirmed operations', async t => {
  const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
  t.after(() => server.httpServer.close());
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(4500);
  await page.addInitScript(() => {
    localStorage.setItem('valkyrie_api_base_url', 'https://unused.invalid');
    localStorage.setItem('valkyrie_projects', '[{"name":"Legacy project"}]');
  });
  const origins = new Set();
  const user = { id: 'alice', email: 'alice@example.com', user_metadata: { display_name: 'Alice' } };
  const session = { user, access_token: 'test-access', refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600 };
  let offline = true;
  let rejectProject = true;
  let rejectStream = true;
  let secondProject = false;
  let releaseReply;
  const waiting = new Promise(resolve => { releaseReply = resolve; });
  let turn;
  const submittedModes = [];
  let saved = [];
  const source = { chunk_id: 'k', excerpt: 'The measured value was 42.', document_id: 'd', page: 2, citation: 1, filename: 'library.pdf' };
  let documents = [{ id: 'd', filename: 'library.pdf', byte_size: 100, created_at: '2026-12-22', status: 'failed' }];
  let project;
  let chat = { id: 'c', title: 'Welcome Workspace Chat' };
  await page.route('**/*', route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === origin) return route.continue();
    if (!['fetch', 'xhr'].includes(req.resourceType())) return route.abort();
    if (url.pathname.startsWith('/auth/v1/')) {
      switch (url.pathname.split('/').pop()) {
        case 'signup': return route.fulfill({ json: user });
        case 'recover': return route.fulfill({ json: {} });
        case 'token': return route.fulfill({ json: session });
        case 'user': return route.fulfill({ json: user });
        case 'logout': return route.fulfill({ status: 204 });
        default: return route.abort();
      }
    }
    if (req.headers().authorization !== 'Bearer test-access') return route.abort();
    origins.add(url.origin);
    if (offline) return route.abort();
    const fail = detail => route.fulfill({ status: 503, json: { detail } });
    switch (`${req.method()} ${url.pathname}`) {
      case 'GET /me': return route.fulfill({ json: user });
      case 'GET /projects': return route.fulfill({ json: { projects: project ? (secondProject ? [{ ...project, pm_chats: chat ? [chat] : [] }, { id: 'other', name: 'Notebook' }] : [project]) : [] } });
      case 'POST /projects':
        if (rejectProject) return fail('Save failed');
        project = req.postDataJSON();
        return route.fulfill({ json: { project: [project] } });
      case `PATCH /projects/${project?.id}`:
        Object.assign(project, req.postDataJSON());
        return route.fulfill({ json: { project: [project] } });
      case `GET /chats/${project?.id}`:
        return route.fulfill({ json: { chats: chat ? [chat] : [] } });
      case 'GET /chats/other': return route.fulfill({ json: { chats: [{ id: 'other-chat', title: 'Other conversation' }] } });
      case 'GET /messages/other-chat': return route.fulfill({ json: { messages: [] } });
      case 'GET /messages/c': return route.fulfill({ json: { messages: saved } });
      case 'DELETE /chats/c':
        chat = null;
        return route.fulfill({ json: { deleted: 'c' } });
      case `DELETE /projects/${project?.id}`: {
        const deleted = project.id;
        project = null;
        return route.fulfill({ json: { deleted } });
      }
      case 'POST /chats': return route.fulfill({ json: { chat: [chat] } });
      case 'PATCH /chats':
        chat.title = req.postDataJSON().title;
        return route.fulfill({ json: { chat: [chat] } });
      case `GET /projects/${project?.id}/documents`: return route.fulfill({json:{documents}});
      case 'GET /documents/d/file': return route.fulfill({contentType:'application/pdf',body:'%PDF-1.7'});
      case 'POST /documents/d/retry':
        Object.assign(documents[0], { status: 'pending', stored_chunks: 1, total_chunks: 2 });
        setTimeout(() => Object.assign(documents[0], { status: 'ready', stored_chunks: 2 }), 1200);
        return route.fulfill({json:{document_id:'d'}});
      case 'DELETE /documents/d':
        documents = [];
        return route.fulfill({json:{deleted:'d'}});
      case 'POST /upload': {
        const data = req.postDataBuffer().toString();
        if (data.includes('failed.pdf')) return fail('Index failed');
        const filename = data.includes('https://example.org/article') ? 'Article.web.pdf' : 'Notes.image.pdf';
        return route.fulfill({status:202,json:{project_id:project.id,document_id:'new',filename,status:'pending'}});
      }
      case 'POST /stream-chat': {
        const body = req.postDataJSON();
        submittedModes.push(body.mode);
        if (rejectStream) {
          turn = body.turn_id;
          return fail('Generation failed');
        }
        if (body.question === 'Delayed reply') {
          return waiting.then(() => route.fulfill({
            contentType: 'application/x-ndjson',
            body: JSON.stringify({ type: 'complete', id: 'delayed', content: 'Only in original chat' }) + '\n',
          }));
        }
        assert.equal(body.turn_id, turn);
        saved = [{ id: 'a', role: 'assistant', content: 'Source data: 42 [1]', sources: [source] }];
        const events = [
          { type: 'text', text: 'Source data: 42' },
          { type: 'sources', sources: [source] },
          { type: 'complete', id: 'a', content: 'Source data: 42' },
        ];
        return route.fulfill({ contentType: 'application/x-ndjson', body: events.map(e => JSON.stringify(e)).join('\n') + '\n' });
      }
      default: return route.abort();
    }
  });
  const click = name => page.getByRole('button', { name, exact: true }).click();
  const fill = (name, value) => page.locator(`input[name=${name}]`).fill(value);
  await page.goto(origin);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const assertMoving = async selector => {
    const pet = page.locator(selector).first();
    await pet.waitFor();
    const pose = () => pet.evaluate(node => getComputedStyle(node).transform);
    const initial = await pose();
    await page.waitForTimeout(300);
    assert.notEqual(await pose(), initial, `Expected motion on ${selector}`);
  };
  await assertMoving('.lp-crew-main svg');
  await click('Pause mascot animations');
  await page.reload();
  await page.locator('.lp-crew-main svg').waitFor();
  assert.equal(await page.locator('.lp-crew-main svg').evaluate(el => el.getAnimations().length), 0);
  await click('Play mascot animations');
  await assertMoving('.lp-crew-main svg');
  await page.locator('.lp-nav').getByRole('button', {name:'Create account'}).click();
  await assertMoving('.pm-auth-brand svg');
  assert.equal(origins.size, 0);
  await fill('name', 'Alice');
  await fill('email', user.email);
  await fill('password', 'test-only-password');
  await click('Create account');
  await page.getByText(/Check your email/).waitFor();
  await page.goto(`${origin}/confirm?code=confirmed`);
  await page.getByText(/Cannot reach/).waitFor();
  await click('Sign out');
  await page.locator('.lp-hero').waitFor();
  await page.locator('.lp-footer').getByRole('button', {name:'Sign in'}).click();
  await click('Forgot password?');
  await fill('email', user.email);
  await click('Send reset link');
  await page.getByText(/If registered/).waitFor();
  await page.goto(`${origin}/reset-password?code=recovery`);
  await fill('password', 'updated-password');
  await fill('repeat', 'updated-password');
  await click('Save new password');
  await page.getByText(/Cannot reach/).waitFor();
  await click('Sign out');
  await page.locator('.lp-nav').getByRole('button', {name:'Sign in'}).click();
  await fill('email', user.email);
  await fill('password', 'updated-password');
  await click('Sign in');
  await page.getByText(/Cannot reach/).waitFor();
  await page.reload();
  await page.getByText(/Cannot reach/).waitFor();
  assert.equal(await page.locator('#empty-state-create-project-btn').count(), 0);
  offline = false;
  await page.getByText('Retry', { exact: true }).click();
  await page.locator('#empty-state-create-project-btn').click();
  assert.equal(await page.getByText('Legacy project').count(), 0);
  const modal = page.locator('#create-project-modal-box');
  const name = modal.locator('input[type=text]');
  await name.fill('Research');
  await modal.locator('textarea').fill('First description');
  await modal.getByText('Create Project', { exact: true }).click();
  await modal.getByText('Save failed').waitFor();
  assert.equal(await name.inputValue(), 'Research');
  rejectProject = false;
  await modal.getByText('Create Project', { exact: true }).click();
  await modal.waitFor({ state: 'hidden' });
  await page.locator('textarea').waitFor();
  await page.locator('#upload-pdf-topbar-btn').click();
  await page.locator('input[type=file]').first().setInputFiles({ name: 'failed.pdf', mimeType: 'application/pdf', buffer: Buffer.from('test') });
  await click('Import source');
  await page.getByText('Index failed').waitFor();
  await click('Close import');
  await page.locator('#inputText').evaluate(el => {
    const data = new DataTransfer();
    data.setData('text/plain','https://example.org/article');
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
  });
  assert.equal(await page.locator('#source-link').inputValue(),'https://example.org/article');
  await click('Import source');
  await page.locator('#sheet').getByText('Article.web.pdf').waitFor();
  await click('Back to chat');
  await click('Add a file or website');
  await page.locator('.pm-import input[type=file]').setInputFiles({name:'Notes.png',mimeType:'image/png',buffer:Buffer.from('fixture')});
  await click('Import source');
  await page.locator('#sheet').getByText('Notes.image.pdf').waitFor();
  await click('Back to chat');
  assert.equal(await page.getByText(/1 this session/).count(), 0);
  const draft = page.locator('textarea');
  await click('Summary');
  await draft.fill('My question');
  await draft.press('Enter');
  await page.getByText('Generation failed').waitFor();
  assert.equal(await draft.inputValue(), 'My question');
  assert.equal(await page.locator('[id^=msg-container-]').count(), 0);
  rejectStream = false;
  // Hold completion until the browser proves that intermediate chunks are formatted.
  await page.evaluate(() => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      const response = await original(...args);
      if (!String(args[0]).endsWith('/stream-chat')) return response;
      window.fetch = original;
      return new Response(new ReadableStream({start(controller) {
        window.pushMarkdown = text => controller.enqueue(new TextEncoder().encode(
          JSON.stringify({type:'text', text}) + '\n'));
        window.finishMarkdown = async () => {
          controller.enqueue(new Uint8Array(await response.arrayBuffer()));
          controller.close();
        };
        window.pushMarkdown('## Results\n\n- **Measured');
      }}), {headers: response.headers});
    };
  });
  await draft.press('Enter');
  const live = page.locator('.stream[aria-busy=true]');
  await live.locator('li strong').waitFor();
  assert.equal(await live.locator('h2').innerText(), 'Results');
  assert.equal(await live.locator('li').innerText(), 'Measured');
  await page.evaluate(() => window.pushMarkdown(' value*'));
  await live.getByText('Measured value', {exact:true}).waitFor();
  await page.evaluate(() => window.pushMarkdown('* is `42'));
  await live.locator('code').waitFor();
  assert.equal(await live.locator('li').innerText(), 'Measured value is 42');
  await page.evaluate(() => window.finishMarkdown());
  await page.getByText('Source data: 42', { exact: true }).waitFor();
  assert.equal(submittedModes.at(-1), 'summary');
  secondProject = true;
  await page.reload();
  await page.getByText('Notebook', {exact: true}).waitFor();
  const mode = page.getByRole('combobox', {name:'Answer mode'});
  assert.equal(await mode.inputValue(), 'summary');
  await mode.selectOption('study');
  await draft.fill('Delayed reply');
  await draft.press('Enter');
  await page.getByText('Stop generation').waitFor();
  await click('Notebook');
  await page.getByText('Generating in another chat').waitFor();
  assert.equal(submittedModes.at(-1), 'study');
  releaseReply();
  await page.getByText('Stop generation').waitFor({state:'hidden'});
  assert.equal(await page.getByText('Only in original chat').count(), 0);
  const search = page.getByRole('searchbox');
  await search.fill('missing name');
  await page.getByText(/No matches/).waitFor();
  await search.fill('my question');
  await page.getByRole('button', {name:'My question', exact:true}).press('Enter');
  await search.fill('');
  await page.setViewportSize({width: 360, height: 740});
  const panel = page.locator('.pm-scroll');
  await page.locator('#chatinner').waitFor();
  assert.ok(await panel.evaluate(el => Number(getComputedStyle(el).zIndex) > 0));
  const anchor = page.locator('#mascotWrap');
  const before = await anchor.boundingBox();
  await assertMoving('#mascotWrap svg');
  assert.deepEqual(await anchor.boundingBox(), before);
  assert.ok(Math.abs(before.x + before.width / 2 - 180) < 1);
  await page.getByTitle('Toggle Sidebar Menu').click();
  await page.getByRole('dialog', {name: 'Workspace menu'}).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', {name: 'Workspace menu'}).waitFor({state:'hidden'});
  assert.ok(await page.getByRole('button', {name:'New chat', exact:true}).evaluate(button => button.getBoundingClientRect().right <= innerWidth));
  await page.setViewportSize({width: 1280, height: 800});
  secondProject = false;
  await click('Manage project Research');
  const editor = page.getByRole('dialog');
  assert.equal(await editor.locator('textarea').inputValue(), 'First description');
  await editor.locator('input').fill('Lab');
  await editor.locator('textarea').fill('Updated description');
  await click('Save changes');
  await click('Manage chat My question');
  await editor.locator('input').fill('Results');
  await click('Save changes');
  await editor.waitFor({ state: 'hidden' });
  await page.reload();
  await click('Source 1: library.pdf, page 2');
  await page.getByText(source.excerpt, {exact:true}).waitFor();
  await click('Close source');
  await click('[1] library.pdf · Page 2');
  await page.getByText(source.excerpt, {exact:true}).waitFor();
  assert.equal(await page.locator('iframe[title="Cited page"]').count(), 0);
  await click('Open original PDF');
  assert.match(await page.locator('iframe[title="Cited page"]').getAttribute('src'), /#page=2$/);
  await click('Close source');
  await click('Documents');
  await click('Retry indexing');
  await page.getByText('1 of 2 chunks saved').waitFor();
  await page.getByText(/KB.*ready/).waitFor({ timeout: 7500 });
  await click('Preview');
  await page.locator('iframe[title="PDF preview"]').waitFor();
  await click('Back to documents');
  const downloaded = page.waitForEvent('download');
  await click('Download');
  assert.equal((await downloaded).suggestedFilename(), 'library.pdf');
  await click('Delete');
  await click('Confirm deletion');
  await page.getByText(/No documents yet/).waitFor();
  await click('Close documents');
  await click('Manage project Lab');
  assert.equal(await editor.locator('textarea').inputValue(), 'Updated description');
  await click('Delete');
  await click('Cancel');
  await click('Manage chat Results');
  await click('Delete');
  await click('Confirm deletion');
  await click('Manage project Lab');
  assert.equal(chat, null);
  await click('Delete');
  await click('Confirm deletion');
  await page.locator('#empty-state-create-project-btn').waitFor();
  await assertMoving('#mascotWrap svg');
  assert.equal(project, null);
  await click('Sign out');
  await page.locator('.lp-hero').waitFor();
  assert.equal(new URL(page.url()).pathname, '/');
  assert.equal(new URL(page.url()).hash, '');
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  assert.equal(await page.locator('.pm-app-host').count(), 0);
  assert.equal(await page.getByText('Research', { exact: true }).count(), 0);
  assert.equal(origins.size, 1);
  assert.ok(!origins.has('https://unused.invalid'));
  let enabled = false;
  await page.route('**/auth/v1/settings', route => route.fulfill({json:{external:{google:enabled}}}));
  await page.locator('.lp-nav').getByRole('button', {name:'Sign in'}).click();
  await click('Continue with Google');
  await page.getByText(/Google sign-in is currently unavailable/).waitFor();
  enabled = true;
  await page.route('**/auth/v1/authorize?*', route => route.fulfill({
    status:302, headers:{location:`${origin}/auth/callback?code=test-google-code`},
  }));
  const authorization = page.waitForRequest('**/auth/v1/authorize?*');
  await click('Continue with Google');
  const params = new URL((await authorization).url()).searchParams;
  assert.equal(params.get('provider'), 'google');
  assert.equal(params.get('redirect_to'), `${origin}/auth/callback`);
  assert.ok(params.get('code_challenge'));
  await page.locator('#empty-state-create-project-btn').waitFor();
  assert.equal(page.url(), `${origin}/`);
});

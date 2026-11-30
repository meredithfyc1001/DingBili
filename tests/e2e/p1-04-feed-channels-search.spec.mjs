import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { buildPerfCardsHtml } from '../fixtures/perf-cards.js';
import { CHANNEL_ENTRIES } from '../../src/sites/bilibili/config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const fixturesDir = path.join(rootDir, 'tests', 'fixtures');
const distScriptPath = path.join(rootDir, 'dist', 'DingBili.user.js');

const FIXTURES = {
  home: fs.readFileSync(path.join(fixturesDir, 'home-feed.html'), 'utf8'),
  search: fs.readFileSync(path.join(fixturesDir, 'search-results.html'), 'utf8'),
  video: fs.readFileSync(path.join(fixturesDir, 'video-detail.html'), 'utf8'),
  unsupported: fs.readFileSync(path.join(fixturesDir, 'unsupported-page.html'), 'utf8'),
};

const DIST_SOURCE = fs.readFileSync(distScriptPath, 'utf8');

async function setupContext(browser, { htmlResolver = null, preInitScript = null } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/*', async (route) => {
    const req = route.request();
    if (req.resourceType() === 'document') {
      const url = new URL(req.url());
      let body;
      if (htmlResolver) {
        body = htmlResolver(url, req);
      }
      if (!body) {
        if (url.hostname === 'search.bilibili.com') body = FIXTURES.search;
        else if (url.pathname.startsWith('/video/')) body = FIXTURES.video;
        else if (url.pathname === '/unsupported') body = FIXTURES.unsupported;
        else body = FIXTURES.home;
      }
      await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
      return;
    }
    await route.abort('blockedbyclient');
  });

  if (preInitScript) await context.addInitScript({ content: preInitScript });
  await context.addInitScript({ content: DIST_SOURCE });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  return { context, page, pageErrors };
}

test.describe('P1-04 Feed, 21 Channels, Navigation, Search & Cross-Origin Appearance (A04)', () => {
  test('A04.1-FEED-TARGETS: handles dedup, late metadata, batch refresh, virtual recycling, bangumi & distinct playback params', async ({ browser }) => {
    const { context, page, pageErrors } = await setupContext(browser, {
      htmlResolver: (url) => {
        if (url.hostname === 'www.bilibili.com' && url.pathname === '/c/music/') {
          return FIXTURES.home.replace(
            '</main>',
            `<button type="button" id="native-batch-btn">换一换</button>
             <a href="https://www.bilibili.com/bangumi/play/ep123" title="音乐番剧样本">音乐番剧样本</a>
             <script>
               window.__batchClicks = 0;
               document.getElementById('native-batch-btn').addEventListener('click', () => {
                 window.__batchClicks += 1;
                 const app = document.getElementById('app');
                 app.querySelectorAll('article.bili-video-card').forEach((n) => n.remove());
                 window.__fixture.addCard({ id: 'BV9zz9999999', title: '换一批新推荐视频', query: '?p=5&t=120' });
               });
             </script></main>`,
          );
        }
        if (url.hostname === 'www.bilibili.com' && url.pathname.startsWith('/video/')) {
          return FIXTURES.video;
        }
        return null;
      },
    });

    try {
      await page.goto('https://www.bilibili.com/c/music/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-msg[data-id="BV1ab1234567"]')).toHaveCount(1);
      await expect(page.locator('.im-msg[data-id="ep123"]')).toHaveCount(1);

      // Verify multi-P/startTime & content source preserved
      expect(await page.locator('.im-msg[data-id="BV1ab1234567"]').getAttribute('data-href')).toBe(
        'https://www.bilibili.com/video/BV1ab1234567/?p=2&t=23',
      );
      expect(await page.locator('.im-msg[data-id="BV1ab1234567"]').getAttribute('data-part')).toBe('2');
      expect(await page.locator('.im-msg[data-id="BV1ab1234567"]').getAttribute('data-start-time')).toBe('23');
      expect(await page.locator('.im-msg[data-id="BV1ab1234567"] .im-msg-source').textContent()).toBe('音乐专区');

      // Dedup + rename + late stats update
      await page.evaluate(() => {
        window.__fixture.addCard({ id: 'BV1ab1234567', title: '重复ID不应新增' });
        const card = document.querySelector('article[data-fixture-card="1"]');
        card.querySelector('h3 a').textContent = '音乐卡更新后标题';
        card.querySelector('h3 a').setAttribute('title', '音乐卡更新后标题');
        card.querySelector('.bili-video-card__stats--text').textContent = '9.9万';
        card.querySelector('.bili-video-card__author').textContent = '晚到作者 · 刚刚';
      });
      await expect(page.locator('.im-msg[data-id="BV1ab1234567"]')).toHaveCount(1);
      await expect(page.locator('.im-msg[data-id="BV1ab1234567"]')).toContainText('音乐卡更新后标题');
      await expect(page.locator('.im-msg[data-id="BV1ab1234567"]')).toContainText('晚到作者');

      // Virtual list recycling retains message with data-card-state="recycled", then re-attaches cleanly
      await page.evaluate(() => {
        const app = document.getElementById('app');
        app.setAttribute('data-virtual-list', '1');
        window.__fixture.addCard({ id: 'BV7xx7777777', title: '虚拟滚动下方新卡' });
        const first = document.querySelector('article[data-fixture-card="1"]');
        first.remove();
      });
      await expect(page.locator('.im-msg[data-id="BV7xx7777777"]')).toHaveCount(1);
      await expect(page.locator('.im-msg[data-id="BV1ab1234567"]')).toHaveCount(1);
      expect(await page.locator('.im-msg[data-id="BV1ab1234567"]').getAttribute('data-card-state')).toBe('recycled');

      // Re-attach same ID -> transitions back to live without duplicating
      await page.evaluate(() => {
        window.__fixture.addCard({ id: 'BV1ab1234567', title: '回滚重挂标题', query: '?p=2&t=23' });
      });
      await expect.poll(() =>
        page.locator('.im-msg[data-id="BV1ab1234567"]').getAttribute('data-card-state'),
      ).toBe('live');
      await expect(page.locator('.im-msg[data-id="BV1ab1234567"]')).toHaveCount(1);

      // Active batch refresh ("换一换") triggers native handler once and replaces old batch
      await page.locator('.im-chat-panel [data-act="refresh"]').click();
      await expect(page.locator('.im-msg[data-id="BV9zz9999999"]')).toHaveCount(1);
      await expect(page.locator('.im-msg[data-id="BV7xx7777777"]')).toHaveCount(0);
      expect(await page.evaluate(() => window.__batchClicks)).toBe(1);

      // Click multi-P target from feed -> navigates with ?p=5&t=120 intact and saves return origin
      await page.locator('.im-msg[data-id="BV9zz9999999"] .im-video').click();
      await page.waitForURL('https://www.bilibili.com/video/BV9zz9999999/?p=5&t=120');
      expect(await page.evaluate(() => window.__dingbiliNavigation().currentTarget.part)).toBe('5');
      expect(await page.evaluate(() => window.__dingbiliNavigation().currentTarget.startTime)).toBe('120');

      // Open same BV from feed with ?p=2&t=23#feed vs ?p=3&t=88#search
      await page.goto('https://www.bilibili.com/video/BV1ab1234567/?p=2&t=23#feed', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-thread-pin')).toHaveAttribute(
        'data-href',
        'https://www.bilibili.com/video/BV1ab1234567/?p=2&t=23#feed',
      );
      await page.goto('https://www.bilibili.com/video/BV1ab1234567/?p=3&t=88#search', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-thread-pin')).toHaveAttribute('data-part', '3');
      await expect(page.locator('.im-thread-pin')).toHaveAttribute('data-start-time', '88');
      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('A04.2-21CHANNELS-SEARCH-IME-RETRY: validates all 21 channel links, special chars, IME, single-flight sort/page, timeout & retry', async ({ browser }) => {
    const { context, page, pageErrors } = await setupContext(browser);
    try {
      await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-chat-panel')).toBeVisible();

      // Verify all 21 channels in sidebar .im-list-body
      const sidebarHrefs = await page.evaluate(() =>
        Object.fromEntries(
          [...document.querySelectorAll('.im-list-body .im-conv[data-id^="channel:"]')].map((a) => [
            a.dataset.id,
            a.getAttribute('href'),
          ]),
        ),
      );
      expect(Object.keys(sidebarHrefs).length).toBe(21);
      for (const [key, , pathname] of CHANNEL_ENTRIES) {
        const u = new URL(sidebarHrefs[`channel:${key}`]);
        expect(u.protocol).toBe('https:');
        expect(u.hostname).toBe('www.bilibili.com');
        expect(u.pathname).toBe(pathname);
        expect(u.search).toBe('');
      }

      // IME composition Enter in .im-list-search-input must NOT navigate while composing
      await page.locator('.im-list-search-input').focus();
      await page.evaluate(() => {
        const inp = document.querySelector('.im-list-search-input');
        inp.value = 'yinyue';
        inp.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: 'yinyue' }));
      });
      await page.keyboard.press('Enter');
      await page.waitForTimeout(150);
      expect(page.url()).toBe('https://www.bilibili.com/');

      // Finish composition and test special-character lossless keyword navigation
      await page.evaluate(() => {
        const inp = document.querySelector('.im-list-search-input');
        inp.value = '音乐 & 舞蹈 #1';
        inp.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '音乐' }));
      });
      await page.waitForTimeout(60);
      await page.keyboard.press('Enter');
      await page.waitForURL(/^https:\/\/search\.bilibili\.com\/all\?keyword=/);
      await expect(page.locator('.im-search-view')).toBeVisible();
      expect(await page.locator('.im-search-query').inputValue()).toBe('音乐 & 舞蹈 #1');

      // IME Enter inside .im-search-query also does not navigate while composing
      const urlBeforeIme = page.url();
      await page.evaluate(() => {
        const inp = document.querySelector('.im-search-query');
        inp.value = 'test-ime';
        inp.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: 'test' }));
      });
      await page.locator('.im-search-query').press('Enter');
      await page.waitForTimeout(150);
      expect(page.url()).toBe(urlBeforeIme);
      await page.evaluate(() => {
        const inp = document.querySelector('.im-search-query');
        inp.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'test' }));
        inp.value = '交流群';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      });

      // Verify ALL 21 channels appear cleanly inside search 群组 tab with exact HTTPS www links
      await page.locator('[data-search-tab="群组"]').click();
      const groupLinks = await page.evaluate(() =>
        [...document.querySelectorAll('.im-search-results a[data-search-group="1"]')].map((a) => a.getAttribute('href')),
      );
      expect(groupLinks.length).toBe(21);
      for (const href of groupLinks) {
        const u = new URL(href);
        expect(u.protocol).toBe('https:');
        expect(u.hostname).toBe('www.bilibili.com');
        expect(u.search).toBe('');
      }

      // Specific query '音乐' -> https://www.bilibili.com/c/music/
      await page.evaluate(() => {
        const inp = document.querySelector('.im-search-query');
        inp.value = '音乐';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const musicGroupHref = await page.locator('.im-search-results a[data-search-group="1"]').first().getAttribute('href');
      expect(musicGroupHref).toBe('https://www.bilibili.com/c/music/');

      // Restore keyword matching page query to test sort + timeout + retry recovery
      await page.locator('.im-search-query').fill('音乐 & 舞蹈 #1');
      await page.locator('[data-search-tab="视频"]').click();
      await page.locator('.im-search-filter').click();

      // Configure sort button to mark active & update cards; double-click must trigger native sort once
      await page.evaluate(() => {
        const sortBtn = document.querySelector('#sort-bar button[data-sort="pubdate"]');
        sortBtn.addEventListener('click', () => {
          sortBtn.classList.add('vui_button--active');
        });
      });
      const sortUiBtn = page.locator('.im-search-filters [data-sort="最新发布"]');
      await sortUiBtn.click();
      expect(await page.evaluate(() => window.__fixture.sortClicks)).toEqual(['最新发布']);

      // Simulate hanging pagination: click next page -> shows pending -> times out after ~5s WITHOUT marking old results fresh -> retry recovers page 2
      await page.evaluate(() => {
        const oldNext = document.getElementById('next-page-btn');
        const clone = oldNext.cloneNode(true);
        oldNext.replaceWith(clone);
        window.__hangAttempts = 0;
        clone.addEventListener('click', () => {
          window.__hangAttempts += 1;
          if (window.__hangAttempts === 1) return; // first attempt times out
          window.__fixture.nextClicks += 1;
          window.__fixture.page = 2;
          document.getElementById('search-cards').innerHTML =
            '<article class="bili-video-card" data-page="2"><h3><a href="https://www.bilibili.com/video/BV3ef3456789/" title="重试成功第二页视频">重试成功第二页视频</a></h3><a href="https://space.bilibili.com/20002" class="bili-video-card__author">音乐作者乙 · 刚刚</a><span class="bili-video-card__stats--text">456</span></article>';
          document.getElementById('page-indicator').textContent = '2';
        });
      });

      await page.locator('[data-page="next"]').click();
      await expect(page.locator('[data-search-timeout="1"]')).toBeVisible({ timeout: 9000 });
      expect(await page.evaluate(() => window.__hangAttempts)).toBe(1);
      await page.locator('[data-search-retry]').click();
      await expect(page.locator('.im-search-results')).toContainText('重试成功第二页视频');
      expect(await page.evaluate(() => window.__hangAttempts)).toBe(2);
      expect(await page.evaluate(() => window.__fixture.nextClicks)).toBe(1);

      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('A04.3-INCREMENTAL-SCAN: 30 and 300 card fixtures perform 0 full-card scans on unrelated spans and 1 extraction on +1/rename', async ({ browser }) => {
    for (const count of [30, 300]) {
      const html = buildPerfCardsHtml(count);
      const { context, page, pageErrors } = await setupContext(browser, {
        htmlResolver: () => html,
      });
      try {
        await page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-msg')).toHaveCount(count);
        await page.waitForTimeout(400);

        const metrics = await page.evaluate(async () => {
          const CARD_SEL = '.bili-video-card, .video-card, .video-card-reco, .video-page-card-small, .rank-item';
          const TITLE_SEL = 'h3 a[href], a.title[href], .info a[href]';
          const origQsa = document.querySelectorAll.bind(document);
          const origElQs = Element.prototype.querySelector;
          let cardQueryCount = 0;
          let titleQueryCount = 0;

          document.querySelectorAll = function patchedQsa(sel) {
            if (sel === CARD_SEL) cardQueryCount += 1;
            return origQsa(sel);
          };
          Element.prototype.querySelector = function patchedQs(sel) {
            if (sel === TITLE_SEL && this.matches && this.matches('article.bili-video-card')) {
              titleQueryCount += 1;
            }
            return origElQs.call(this, sel);
          };

          try {
            const baseExtracted = window.__dingbiliNavigation().feedMetrics.extractedCardCount;
            const span = document.createElement('span');
            span.dataset.unrelatedProbe = '1';
            document.getElementById('app').appendChild(span);
            await new Promise((r) => setTimeout(r, 350));

            const afterSpan = {
              cardQueryCount,
              titleQueryCount,
              extractedDelta: window.__dingbiliNavigation().feedMetrics.extractedCardCount - baseExtracted,
            };

            cardQueryCount = 0;
            titleQueryCount = 0;
            const beforeAdd = window.__dingbiliNavigation().feedMetrics.extractedCardCount;
            const newCard = document.createElement('article');
            newCard.className = 'bili-video-card';
            newCard.innerHTML =
              '<h3><a href="https://www.bilibili.com/video/BV8new123456/" title="新增增量卡片">新增增量卡片</a></h3><a class="bili-video-card__author">新作者 · 刚刚</a>';
            document.getElementById('app').appendChild(newCard);
            await new Promise((r) => setTimeout(r, 350));

            const afterAdd = {
              cardQueryCount,
              titleQueryCount,
              extractedDelta: window.__dingbiliNavigation().feedMetrics.extractedCardCount - beforeAdd,
              hasNewMsg: Boolean(document.querySelector('.im-msg[data-id="BV8new123456"]')),
            };

            cardQueryCount = 0;
            titleQueryCount = 0;
            const beforeRename = window.__dingbiliNavigation().feedMetrics.extractedCardCount;
            const a = newCard.querySelector('h3 a');
            a.setAttribute('title', '增量改题后卡片');
            a.textContent = '增量改题后卡片';
            await new Promise((r) => setTimeout(r, 350));

            const afterRename = {
              cardQueryCount,
              titleQueryCount,
              extractedDelta: window.__dingbiliNavigation().feedMetrics.extractedCardCount - beforeRename,
              renamedText: document.querySelector('.im-msg[data-id="BV8new123456"] .im-tw-body')?.textContent || '',
            };

            return { afterSpan, afterAdd, afterRename };
          } finally {
            document.querySelectorAll = origQsa;
            Element.prototype.querySelector = origElQs;
          }
        });

        expect(metrics.afterSpan).toEqual({ cardQueryCount: 0, titleQueryCount: 0, extractedDelta: 0 });
        expect(metrics.afterAdd).toEqual({
          cardQueryCount: 0,
          titleQueryCount: 1,
          extractedDelta: 1,
          hasNewMsg: true,
        });
        expect(metrics.afterRename).toEqual({
          cardQueryCount: 0,
          titleQueryCount: 1,
          extractedDelta: 1,
          renamedText: '增量改题后卡片',
        });
        expect(pageErrors).toEqual([]);
      } finally {
        await context.close();
      }
    }
  });

  test('A04.4-CROSS-ORIGIN-FIRST-SEARCH-F1-F4: verifies clean search default, first-hop propagation, explicit target override, and F1-F4 recovery', async ({ browser }) => {
    // 1. Direct clean search.bilibili.com -> dingtalk + F2 reload + invalid hash tokens ignored
    const cleanDirect = await setupContext(browser);
    try {
      await cleanDirect.page.goto('https://search.bilibili.com/all?keyword=direct', { waitUntil: 'domcontentloaded' });
      await expect(cleanDirect.page.locator('.im-search-view')).toBeVisible();
      expect(await cleanDirect.page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('dingtalk');
      await cleanDirect.page.reload({ waitUntil: 'domcontentloaded' });
      await expect(cleanDirect.page.locator('.im-search-view')).toBeVisible();
      expect(await cleanDirect.page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('dingtalk');
      expect(cleanDirect.pageErrors).toEqual([]);
    } finally {
      await cleanDirect.context.close();
    }

    const rejectedHashes = await setupContext(browser);
    try {
      await rejectedHashes.page.goto('https://search.bilibili.com/all?keyword=sec#dingbili_skin=native', { waitUntil: 'domcontentloaded' });
      await expect(rejectedHashes.page.locator('.im-search-view')).toBeVisible();
      expect(await rejectedHashes.page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('dingtalk');
      expect(rejectedHashes.pageErrors).toEqual([]);
    } finally {
      await rejectedHashes.context.close();
    }

    // 2. From www (clean empty -> dingtalk, explicit dingtalk, explicit wecom) initiate search to clean search origin -> inherits source skin on first paint, F2, F3, F4
    for (const seedMode of ['empty-www', 'explicit-dingtalk']) {
      const fromWww = await setupContext(browser, {
        preInitScript:
          seedMode === 'explicit-dingtalk'
            ? `if (location.hostname === 'www.bilibili.com' && !sessionStorage.getItem('__seeded_dt')) {
                 sessionStorage.setItem('__seeded_dt', '1');
                 localStorage.setItem('dingbili-prefs-v1', JSON.stringify({ version: 1, skin: 'dingtalk', skinExplicit: true }));
               }`
            : null,
      });
      try {
        await fromWww.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await expect(fromWww.page.locator('.im-chat-panel')).toBeVisible();
        await fromWww.page.locator('.im-list-search-input').fill(`首跳-${seedMode}`);
        await fromWww.page.locator('.im-list-search-input').press('Enter');
        await fromWww.page.waitForURL(/^https:\/\/search\.bilibili\.com\/all\?keyword=/);

        await expect(fromWww.page.locator('.im-search-view')).toBeVisible();
        expect(await fromWww.page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('dingtalk');
        expect(await fromWww.page.evaluate(() => location.hash)).toBe('');
        expect(await fromWww.page.evaluate(() => new URLSearchParams(location.search).get('keyword'))).toBe(`首跳-${seedMode}`);
        expect(fromWww.pageErrors).toEqual([]);
      } finally {
        await fromWww.context.close();
      }
    }

    const fromWecom = await setupContext(browser);
    try {
      await fromWecom.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(fromWecom.page.locator('.im-chat-panel')).toBeVisible();
      await fromWecom.page.locator('.xim-skin-btn').first().click();
      await fromWecom.page.locator('.xim-skin-menu [data-skin="wecom"]').click();
      await expect.poll(() => fromWecom.page.evaluate(() => document.documentElement.getAttribute('data-xim-skin'))).toBe('wecom');

      await fromWecom.page.locator('.im-search-launcher').click();
      await expect(fromWecom.page.locator('.im-search-query')).toBeVisible();
      await fromWecom.page.locator('.im-search-query').fill('首跳测试');
      await fromWecom.page.locator('.im-search-submit').click();
      await fromWecom.page.waitForURL(/^https:\/\/search\.bilibili\.com\/all\?keyword=/);

      await expect(fromWecom.page.locator('.im-search-view')).toBeVisible();
      expect(await fromWecom.page.evaluate(() => document.documentElement.getAttribute('data-xim-skin'))).toBe('wecom');
      expect(await fromWecom.page.evaluate(() => location.hash)).toBe('');
      expect(await fromWecom.page.evaluate(() => new URLSearchParams(location.search).get('keyword'))).toBe('首跳测试');

      // F2 reload retains wecom
      await fromWecom.page.reload({ waitUntil: 'domcontentloaded' });
      await expect(fromWecom.page.locator('.im-search-view')).toBeVisible();
      expect(await fromWecom.page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('wecom');

      // F3 back to www & forward to search
      await fromWecom.page.goBack();
      await expect(fromWecom.page.locator('.im-chat-panel')).toBeVisible();
      await fromWecom.page.goForward();
      await expect(fromWecom.page.locator('.im-search-view')).toBeVisible();
      expect(await fromWecom.page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('wecom');

      // F4 cold reopen in same browser context retains wecom without hash
      const coldPage = await fromWecom.context.newPage();
      await coldPage.goto('https://search.bilibili.com/all?keyword=reopen', { waitUntil: 'domcontentloaded' });
      await expect(coldPage.locator('.im-search-view')).toBeVisible();
      expect(await coldPage.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('wecom');
      await coldPage.close();
      expect(fromWecom.pageErrors).toEqual([]);
    } finally {
      await fromWecom.context.close();
    }

    // 3. Explicit target theme ('feishu') on search wins over source ('wecom')
    const explicitFeishu = await setupContext(browser, {
      preInitScript: `
        if (location.hostname === 'search.bilibili.com' && !sessionStorage.getItem('__seeded_feishu')) {
          sessionStorage.setItem('__seeded_feishu', '1');
          localStorage.setItem('dingbili-prefs-v1', JSON.stringify({ version: 1, skin: 'feishu', skinExplicit: true }));
        }
      `,
    });
    try {
      await explicitFeishu.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(explicitFeishu.page.locator('.im-chat-panel')).toBeVisible();
      await explicitFeishu.page.locator('.xim-skin-btn').first().click();
      await explicitFeishu.page.locator('.xim-skin-menu [data-skin="wecom"]').click();
      await explicitFeishu.page.locator('.im-search-launcher').click();
      await explicitFeishu.page.locator('.im-search-query').fill('目标覆盖');
      await explicitFeishu.page.locator('.im-search-submit').click();
      await explicitFeishu.page.waitForURL(/^https:\/\/search\.bilibili\.com\/all\?keyword=/);

      await expect(explicitFeishu.page.locator('.im-search-view')).toBeVisible();
      expect(await explicitFeishu.page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('feishu');
      await explicitFeishu.page.reload({ waitUntil: 'domcontentloaded' });
      expect(await explicitFeishu.page.evaluate(() => window.__dingbiliAdapters().themeId)).toBe('feishu');
      expect(explicitFeishu.pageErrors).toEqual([]);
    } finally {
      await explicitFeishu.context.close();
    }

    // 4. Explicit target 'native' on search stays usable native across first paint, F2, F3, F4; plus F1-F4 native recovery
    const explicitNative = await setupContext(browser, {
      preInitScript: `
        if (location.hostname === 'search.bilibili.com' && !sessionStorage.getItem('__seeded_native')) {
          sessionStorage.setItem('__seeded_native', '1');
          localStorage.setItem('dingbili-prefs-v1', JSON.stringify({ version: 1, viewMode: 'native', viewModeExplicit: true }));
        }
      `,
    });
    try {
      await explicitNative.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(explicitNative.page.locator('.im-chat-panel')).toBeVisible();
      await explicitNative.page.locator('.im-list-search-input').fill('原生目标');
      await explicitNative.page.locator('.im-list-search-input').press('Enter');
      await explicitNative.page.waitForURL(/^https:\/\/search\.bilibili\.com\/all\?keyword=/);

      await expect(explicitNative.page.locator('.im-search-view')).toHaveCount(0);
      await expect(explicitNative.page.locator('.im-chat-panel')).toHaveCount(0);
      await expect(explicitNative.page.locator('.xim-fab')).toBeVisible();
      expect(await explicitNative.page.evaluate(() => document.getElementById('orig-search')?.getAttribute('href'))).toBe('data:,native-search');
      expect(await explicitNative.page.evaluate(() => window.__dingbiliLifecycle().activeSessionStats)).toEqual({
        disposed: true,
        listeners: 0,
        observers: 0,
        timeouts: 0,
        intervals: 0,
        rafs: 0,
        nodes: 0,
      });

      // F1 FAB remounts IM on search, then [data-search-native] cleanly exits back to native in same document
      await explicitNative.page.locator('.xim-fab').click();
      await expect(explicitNative.page.locator('.im-search-view')).toBeVisible();
      await explicitNative.page.locator('.im-search-toolbar [data-search-native]').click();
      await expect(explicitNative.page.locator('.im-search-view')).toHaveCount(0);
      await expect(explicitNative.page.locator('.im-chat-panel')).toHaveCount(0);
      expect(await explicitNative.page.title()).toBe('音乐 - 哔哩哔哩_bilibili');
      expect(await explicitNative.page.evaluate(() => document.getElementById('orig-search')?.getAttribute('href'))).toBe('data:,native-search');

      // F2 reload preserves native
      await explicitNative.page.reload({ waitUntil: 'domcontentloaded' });
      await expect(explicitNative.page.locator('.im-search-view')).toHaveCount(0);
      await expect(explicitNative.page.locator('.xim-fab')).toBeVisible();

      // F3 back/forward retains native; F4 reopen retains native
      await explicitNative.page.goBack();
      await explicitNative.page.goForward();
      await expect(explicitNative.page.locator('.im-search-view')).toHaveCount(0);
      const coldNative = await explicitNative.context.newPage();
      await coldNative.goto('https://search.bilibili.com/all?keyword=native-reopen', { waitUntil: 'domcontentloaded' });
      await expect(coldNative.locator('.im-search-view')).toHaveCount(0);
      await expect(coldNative.locator('.xim-fab')).toBeVisible();
      await coldNative.close();
      expect(explicitNative.pageErrors).toEqual([]);
    } finally {
      await explicitNative.context.close();
    }
  });
});

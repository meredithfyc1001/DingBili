import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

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

function buildP106VideoHtml({
  videoId = 'BV1p106a0610',
  title = 'P1-06 评论样本视频',
  editorMode = 'dual-box',
  scenario = 'pagination-identity',
} = {}) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta property="og:image" content="https://i0.hdslb.com/bfs/archive/${videoId}.jpg" />
  <title>${title}_哔哩哔哩</title>
  <link rel="icon" id="orig-video" href="data:,native-${videoId}" />
</head>
<body>
  <header id="biliMainHeader" class="bili-header">
    <button type="button" class="header-login-entry login-btn">登录</button>
  </header>
  <main id="app">
    <section id="viewbox_report">
      <h1 class="video-title" title="${title}">${title}</h1>
      <div class="video-info-detail">
        <a class="up-name" href="https://space.bilibili.com/30006">P106样本UP</a>
        <span class="pubdate-text">2026-12-01 10:00:00</span>
        <span class="view-text">3.6万</span>
      </div>
    </section>
    <section id="player-origin">
      <div id="bilibili-player" style="height:188px">
        <video id="native-video" muted loop playsinline preload="auto" width="96" height="64"></video>
      </div>
      <div id="player-sibling">player-sibling</div>
    </section>
    <section id="comment-origin"></section>
  </main>
  <script>
    (function initP106Fixture() {
      const config = ${JSON.stringify({ videoId, title, editorMode, scenario })};
      const fx = {
        videoId: config.videoId,
        rootLoadClicks: 0,
        subLoadClicks: 0,
        replyClicks: [],
        cancelClicks: 0,
        nativeHostInputEvents: 0,
        publishedTargets: [],
        publishPlan: [],
        delayedTimers: [],
        origComments: null,
        recycleFirstFloor: null,
        triggerMutation: null,
        swapToVideoB: null,
        scheduleDelayedSubLoadForVideoA: null,
      };

      function createRichBody(text, emojiAlt, emojiSrc) {
        const body = document.createElement('div');
        body.id = 'contents';
        body.appendChild(document.createTextNode(text));
        if (emojiAlt) {
          const em = document.createElement('img');
          em.className = 'emoji';
          em.alt = emojiAlt;
          em.src = emojiSrc || 'https://i0.hdslb.com/bfs/emote/miao.png';
          body.appendChild(em);
        }
        return body;
      }

      function createPicturesRenderer(urls) {
        const picHost = document.createElement('bili-comment-pictures-renderer');
        const psr = picHost.attachShadow({ mode: 'open' });
        for (const u of urls) {
          const img = document.createElement('img');
          img.src = u;
          psr.appendChild(img);
        }
        return picHost;
      }

      function makeBox({
        placeholder = '发一条友善的评论',
        onPublish,
        onCancel = null,
        withCancelBtn = false,
        cancelBtnHidden = true,
      }) {
        const box = document.createElement('bili-comment-box');
        const bsr = box.attachShadow({ mode: 'open' });
        const body = document.createElement('div');
        body.id = 'body';
        const ta = document.createElement('textarea');
        ta.id = 'editor-textarea';
        ta.placeholder = placeholder;
        ta.addEventListener('input', () => {
          fx.nativeHostInputEvents += 1;
        });
        body.appendChild(ta);

        const preview = document.createElement('div');
        preview.setAttribute('data-reply-preview', '');
        preview.hidden = true;
        body.appendChild(preview);

        const footer = document.createElement('div');
        footer.id = 'footer';
        if (withCancelBtn) {
          const cBtn = document.createElement('button');
          cBtn.type = 'button';
          cBtn.setAttribute('data-cancel-reply', '1');
          cBtn.hidden = cancelBtnHidden;
          cBtn.textContent = '取消回复';
          cBtn.addEventListener('click', () => onCancel?.());
          footer.appendChild(cBtn);
        }
        const pubWrap = document.createElement('div');
        pubWrap.id = 'pub';
        const pubBtn = document.createElement('button');
        pubBtn.type = 'button';
        pubBtn.textContent = '发布';
        pubBtn.addEventListener('click', () => onPublish(ta.value, box));
        pubWrap.appendChild(pubBtn);
        footer.appendChild(pubWrap);

        bsr.append(body, footer);
        return box;
      }

      function applyPublishOutcome(box, host, record) {
        fx.publishedTargets.push(record);
        const nextPlan = fx.publishPlan.length ? fx.publishPlan.shift() : { status: 'confirmed', reason: '' };
        if (nextPlan.asyncMs) {
          box.removeAttribute('data-publish-status');
          box.removeAttribute('data-publish-reason');
          host.removeAttribute('data-publish-status');
          host.removeAttribute('data-publish-reason');
          setTimeout(() => {
            if (nextPlan.status) box.setAttribute('data-publish-status', nextPlan.status);
            if (nextPlan.reason) box.setAttribute('data-publish-reason', nextPlan.reason);
          }, nextPlan.asyncMs);
          return;
        }
        if (nextPlan.status) box.setAttribute('data-publish-status', nextPlan.status);
        else box.removeAttribute('data-publish-status');
        if (nextPlan.reason) box.setAttribute('data-publish-reason', nextPlan.reason);
        else box.removeAttribute('data-publish-reason');
      }

      function buildCommentsHost(specName, vidId) {
        const host = document.createElement('bili-comments');
        host.id = 'native-comments-' + vidId;
        const sr = host.attachShadow({ mode: 'open' });

        let currentTargetRpid = '';
        let topBox = null;

        if (config.editorMode === 'single-box') {
          topBox = makeBox({
            withCancelBtn: true,
            onCancel: () => {
              fx.cancelClicks += 1;
              currentTargetRpid = '';
              host.removeAttribute('data-reply-rpid');
              topBox.removeAttribute('data-reply-rpid');
              topBox.removeAttribute('data-reply-target');
              topBox.shadowRoot.querySelector('textarea').placeholder = '发一条友善的评论';
              const pr = topBox.shadowRoot.querySelector('[data-reply-preview]');
              pr.hidden = true;
              pr.textContent = '';
              topBox.shadowRoot.querySelector('[data-cancel-reply]').hidden = true;
            },
            onPublish: (val, box) => {
              applyPublishOutcome(box, host, {
                mode: 'single-box',
                targetRpid: currentTargetRpid,
                isTopLevel: !currentTargetRpid,
                text: val,
              });
            },
          });
          sr.appendChild(topBox);
        } else {
          const headerRenderer = document.createElement('bili-comments-header-renderer');
          const hsr = headerRenderer.attachShadow({ mode: 'open' });
          topBox = makeBox({
            onPublish: (val, box) => {
              applyPublishOutcome(box, host, {
                mode: 'top-level',
                targetRpid: '',
                isTopLevel: true,
                text: val,
              });
            },
          });
          hsr.appendChild(topBox);
          sr.appendChild(headerRenderer);
        }

        const feed = document.createElement('div');
        feed.id = 'feed';
        sr.appendChild(feed);

        const continuations = document.createElement('div');
        continuations.id = 'continuations';
        sr.appendChild(continuations);

        function activateReply({ thread, replyContainer, replyBtn, targetKey, targetRpid, targetName, targetContent }) {
          fx.replyClicks.push(targetKey || targetRpid || targetName);
          if (config.editorMode === 'single-box') {
            currentTargetRpid = targetRpid || '';
            if (targetRpid) {
              host.setAttribute('data-reply-rpid', targetRpid);
              topBox.setAttribute('data-reply-rpid', targetRpid);
            }
            topBox.setAttribute('data-reply-target', targetName);
            topBox.shadowRoot.querySelector('textarea').placeholder = '回复 @' + targetName + '：';
            const pr = topBox.shadowRoot.querySelector('[data-reply-preview]');
            pr.textContent = '引用 @' + targetName + '：' + targetContent;
            pr.hidden = false;
            topBox.shadowRoot.querySelector('[data-cancel-reply]').hidden = false;
            return;
          }
          if (config.editorMode === 'unconfirmable-sticky') {
            host.setAttribute('data-reply-rpid', targetRpid || targetKey);
            replyBtn.setAttribute('aria-pressed', 'true');
            return;
          }
          for (const siblingTh of feed.querySelectorAll('bili-comment-thread-renderer')) {
            const rc = siblingTh.shadowRoot.querySelector('#reply-container');
            if (rc && siblingTh !== thread) rc.innerHTML = '';
            for (const b of siblingTh.shadowRoot.querySelectorAll('*')) {
              if (b.shadowRoot) b.shadowRoot.querySelector('button[aria-pressed]')?.removeAttribute('aria-pressed');
            }
          }
          replyBtn.setAttribute('aria-pressed', 'true');
          if (targetRpid) host.setAttribute('data-reply-rpid', targetRpid);
          else host.setAttribute('data-reply-rpid', targetKey);

          const inlineBox = makeBox({
            placeholder: '回复 @' + targetName + '：',
            withCancelBtn: true,
            cancelBtnHidden: false,
            onCancel: () => {
              fx.cancelClicks += 1;
              replyContainer.innerHTML = '';
              replyBtn.removeAttribute('aria-pressed');
              host.removeAttribute('data-reply-rpid');
            },
            onPublish: (val, box) => {
              applyPublishOutcome(box, host, {
                mode: 'inline-reply',
                targetRpid: targetRpid || '',
                targetKey: targetKey || '',
                isTopLevel: false,
                text: val,
              });
            },
          });
          inlineBox.setAttribute('data-reply-rpid', targetRpid || targetKey);
          inlineBox.setAttribute('data-reply-target', targetName);
          replyContainer.innerHTML = '';
          replyContainer.appendChild(inlineBox);
        }

        function appendSubReply(thread, repliesWrap, replyContainer, sub) {
          const subEl = document.createElement('bili-comment-reply-renderer');
          if (sub.rpid) subEl.setAttribute('rpid', sub.rpid);
          const ssr = subEl.attachShadow({ mode: 'open' });
          const sName = document.createElement('a');
          sName.id = 'user-name';
          sName.href = 'https://space.bilibili.com/' + (sub.uid || '50001');
          sName.textContent = sub.uname;
          const sBody = createRichBody(sub.content, sub.emojiAlt, sub.emojiSrc);
          const sBtn = document.createElement('button');
          sBtn.type = 'button';
          sBtn.textContent = '回复';
          sBtn.addEventListener('click', () => {
            activateReply({
              thread,
              replyContainer,
              replyBtn: sBtn,
              targetKey: sub.clickTag || sub.rpid || sub.uname,
              targetRpid: sub.rpid || '',
              targetName: sub.uname,
              targetContent: sub.content,
            });
          });
          ssr.append(sName, sBody, sBtn);
          repliesWrap.appendChild(subEl);
          return subEl;
        }

        function appendRootThread(spec) {
          const thread = document.createElement('bili-comment-thread-renderer');
          if (spec.threadId) thread.dataset.fxThread = spec.threadId;
          const tsr = thread.attachShadow({ mode: 'open' });

          const commentEl = document.createElement('bili-comment-renderer');
          if (spec.rpid) commentEl.setAttribute('rpid', spec.rpid);
          if (spec.ambiguous) commentEl.setAttribute('data-ambiguous', '1');
          const csr = commentEl.attachShadow({ mode: 'open' });

          const nameEl = document.createElement('a');
          nameEl.id = 'user-name';
          nameEl.href = 'https://space.bilibili.com/' + (spec.uid || '40001');
          nameEl.textContent = spec.uname;

          const bodyEl = createRichBody(spec.content, spec.emojiAlt, spec.emojiSrc);
          const replyBtn = document.createElement('button');
          replyBtn.type = 'button';
          replyBtn.textContent = '回复';

          const replyContainer = document.createElement('div');
          replyContainer.id = 'reply-container';

          replyBtn.addEventListener('click', () => {
            activateReply({
              thread,
              replyContainer,
              replyBtn,
              targetKey: spec.clickTag || spec.rpid || spec.uname,
              targetRpid: spec.rpid || '',
              targetName: spec.uname,
              targetContent: spec.content,
            });
          });

          csr.append(nameEl, bodyEl);
          if (spec.images && spec.images.length) {
            csr.appendChild(createPicturesRenderer(spec.images));
          }
          csr.appendChild(replyBtn);

          const repliesWrap = document.createElement('div');
          repliesWrap.id = 'replies';
          for (const sub of spec.subs || []) {
            appendSubReply(thread, repliesWrap, replyContainer, sub);
          }

          tsr.append(commentEl, repliesWrap);

          if (spec.subPagingMode === 'full') {
            const subCtrlWrap = document.createElement('div');
            subCtrlWrap.id = 'pagination-body';
            const subBtn = document.createElement('button');
            subBtn.type = 'button';
            subBtn.setAttribute('data-load-more-sub', '1');
            subBtn.textContent = '加载更多';
            subBtn.addEventListener('click', () => {
              fx.subLoadClicks += 1;
              const step = fx.subLoadClicks;
              thread.removeAttribute('data-sub-error');
              if (step === 1) {
                setTimeout(() => {
                  appendSubReply(thread, repliesWrap, replyContainer, {
                    rpid: '1102',
                    uname: '子楼乙',
                    content: '回复 @子楼甲：第二页子回复内容',
                    uid: '50002',
                  });
                }, 160);
              } else if (step === 2) {
                setTimeout(() => {
                  thread.setAttribute('data-sub-error', 'sub-502');
                }, 60);
              } else if (step === 3) {
                // Intentionally stall to trigger timeout
              } else if (step === 4) {
                setTimeout(() => {
                  appendSubReply(thread, repliesWrap, replyContainer, {
                    rpid: '1103',
                    uname: '子楼丙',
                    content: '回复 @子楼乙：重试后末页子回复',
                    uid: '50003',
                  });
                  subBtn.remove();
                  const endEl = document.createElement('div');
                  endEl.setAttribute('data-sub-end', '1');
                  endEl.textContent = '没有更多回复';
                  subCtrlWrap.appendChild(endEl);
                }, 80);
              }
            });
            subCtrlWrap.appendChild(subBtn);
            tsr.appendChild(subCtrlWrap);
          } else if (spec.subPagingMode === 'delayed-race') {
            const subCtrlWrap = document.createElement('div');
            subCtrlWrap.id = 'pagination-body';
            const subBtn = document.createElement('button');
            subBtn.type = 'button';
            subBtn.setAttribute('data-load-more-sub', '1');
            subBtn.textContent = '加载更多';
            subBtn.addEventListener('click', () => {
              fx.subLoadClicks += 1;
              const t = setTimeout(() => {
                appendSubReply(thread, repliesWrap, replyContainer, {
                  rpid: '9999',
                  uname: '迟到脏数据作者',
                  content: '迟到脏数据-不应污染视频乙',
                  uid: '59999',
                });
              }, 380);
              fx.delayedTimers.push(t);
            });
            subCtrlWrap.appendChild(subBtn);
            tsr.appendChild(subCtrlWrap);
          }

          tsr.appendChild(replyContainer);
          feed.appendChild(thread);
          return { thread, repliesWrap, replyContainer };
        }

        if (specName === 'pagination-identity') {
          appendRootThread({
            threadId: 'floor-1',
            rpid: '1001',
            uname: '重名用户',
            content: '完全相同的评论正文 ',
            emojiAlt: '[热词系列_妙啊]',
            images: ['https://i0.hdslb.com/bfs/comment/pic1.jpg'],
            uid: '40101',
            subPagingMode: 'full',
            subs: [
              {
                rpid: '1101',
                uname: '子楼甲',
                content: '回复 @重名用户：第一条历史引用子回复',
                uid: '50001',
              },
            ],
          });
          appendRootThread({
            threadId: 'floor-2',
            rpid: '1002',
            uname: '重名用户',
            content: '完全相同的评论正文',
            uid: '40102',
          });
          appendRootThread({
            threadId: 'floor-3',
            rpid: '',
            clickTag: 'norpid-first',
            uname: '无ID用户A',
            content: '无rpid相同正文',
            uid: '40103',
          });
          appendRootThread({
            threadId: 'floor-4',
            rpid: '',
            clickTag: 'norpid-second',
            uname: '无ID用户A',
            content: '无rpid相同正文',
            uid: '40104',
          });
          appendRootThread({
            threadId: 'floor-5',
            rpid: '',
            ambiguous: true,
            clickTag: 'ambiguous-floor',
            uname: '歧义用户',
            content: '证据不足评论',
            uid: '40105',
          });

          const rootMoreBtn = document.createElement('button');
          rootMoreBtn.type = 'button';
          rootMoreBtn.setAttribute('data-load-more-root', '1');
          rootMoreBtn.textContent = '加载更多';
          rootMoreBtn.addEventListener('click', () => {
            fx.rootLoadClicks += 1;
            const step = fx.rootLoadClicks;
            host.removeAttribute('data-comments-error');
            if (step === 1) {
              setTimeout(() => {
                appendRootThread({
                  threadId: 'floor-6',
                  rpid: '1006',
                  uname: '第二页主楼作者',
                  content: '主楼分页加载新增评论',
                  uid: '40106',
                });
              }, 180);
            } else if (step === 2) {
              setTimeout(() => {
                host.setAttribute('data-comments-error', 'rate-limited');
              }, 60);
            } else if (step === 3) {
              // Intentionally stall to trigger root timeout
            } else if (step === 4) {
              setTimeout(() => {
                appendRootThread({
                  threadId: 'floor-7',
                  rpid: '1007',
                  uname: '末页主楼作者',
                  content: '主楼重试后末页评论',
                  uid: '40107',
                });
                rootMoreBtn.remove();
                const endHint = document.createElement('div');
                endHint.setAttribute('data-comments-end', '1');
                endHint.textContent = '没有更多评论';
                continuations.appendChild(endHint);
              }, 80);
            }
          });
          continuations.appendChild(rootMoreBtn);
        } else if (specName === 'race-video-a') {
          appendRootThread({
            threadId: 'a-floor-1',
            rpid: '201',
            uname: '作者甲',
            content: '视频甲第一楼正文',
            uid: '40201',
            subPagingMode: 'delayed-race',
            subs: [
              {
                rpid: '202',
                uname: '作者乙',
                content: '回复 @作者甲：视频甲历史引用正文',
                uid: '40202',
              },
            ],
          });
        } else if (specName === 'race-video-b') {
          appendRootThread({
            threadId: 'b-floor-1',
            rpid: '301',
            uname: '视频乙作者',
            content: '视频乙独立主楼正文',
            uid: '40301',
          });
        } else if (specName === 'publish-3stage') {
          appendRootThread({
            threadId: 'pub-floor-1',
            rpid: '401',
            uname: '发评目标根楼',
            content: '根楼测试正文',
            uid: '40401',
            subs: [
              {
                rpid: '402',
                uname: '发评目标子楼',
                content: '回复 @发评目标根楼：子楼测试正文',
                uid: '40402',
              },
            ],
          });
        } else if (specName === 'colleague-isolation') {
          appendRootThread({
            threadId: 'iso-floor-1',
            rpid: '501',
            uname: '隔离作者甲',
            content: '真实视频评论隔离样本',
            uid: '40501',
          });
        }

        return host;
      }

      const commentOrigin = document.getElementById('comment-origin');
      const host = buildCommentsHost(config.scenario, config.videoId);
      const sibling = document.createElement('div');
      sibling.id = 'comment-sibling';
      sibling.textContent = 'comment-sibling';
      commentOrigin.append(host, sibling);
      fx.origComments = host;

      fx.recycleFirstFloor = () => {
        const firstThread = fx.origComments.shadowRoot.querySelector('bili-comment-thread-renderer[data-fx-thread="floor-1"]');
        if (firstThread) firstThread.remove();
        return Boolean(firstThread);
      };

      fx.triggerMutation = () => {
        const feed = fx.origComments.shadowRoot.querySelector('#feed');
        const marker = document.createElement('span');
        marker.setAttribute('data-rescan-poke', String(Date.now()));
        feed.appendChild(marker);
      };

      fx.swapToVideoB = () => {
        // Simulate Bilibili SPA navigation from Video A to Video B replacing video title and <bili-comments>
        const h1 = document.querySelector('#viewbox_report .video-title');
        if (h1) {
          h1.textContent = 'P1-06 视频乙标题';
          h1.setAttribute('title', 'P1-06 视频乙标题');
        }
        document.title = 'P1-06 视频乙标题_哔哩哔哩';
        const oldHost = fx.origComments;
        const newHost = buildCommentsHost('race-video-b', 'BV1p106vidB0');
        const origin = document.getElementById('comment-origin');
        if (origin) {
          origin.innerHTML = '';
          const sib = document.createElement('div');
          sib.id = 'comment-sibling';
          sib.textContent = 'comment-sibling';
          origin.append(newHost, sib);
        }
        // Detach oldHost if still borrowed so editor detects host replacement cleanly
        if (oldHost && oldHost.isConnected) {
          oldHost.remove();
        }
        fx.videoBComments = newHost;
        history.pushState({ route: 'video-b' }, '', '/video/BV1p106vidB0/');
      };

      window.__fx = fx;
    })();
  </script>
</body>
</html>`;
}

async function setupContext(browser, { htmlResolver = null, preInitScript = null } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/*', async (route) => {
    const req = route.request();
    if (req.resourceType() === 'document') {
      const url = new URL(req.url());
      let body = htmlResolver ? htmlResolver(url, req) : null;
      if (body == null) {
        if (url.hostname === 'search.bilibili.com') {
          body = FIXTURES.search;
        } else if (url.pathname.startsWith('/video/')) {
          body = FIXTURES.video;
        } else if (url.pathname === '/unsupported') {
          body = FIXTURES.unsupported;
        } else {
          body = FIXTURES.home;
        }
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

async function clickRootReply(msgLocator) {
  await msgLocator.hover();
  await msgLocator.locator('.im-msg-tool[data-action="native-reply"]').click();
}

test.describe('P1-06 Comments, Two-Level Pagination, Publish Delegation & Virtual Chat (A06)', () => {
  test('A06.1: two-level pagination (normal/end/timeout/error/retry, 1-call guard), honest unknown total, duplicate names/text, missing rpid, media/emoji & recycled DOM', async ({ browser }) => {
    test.setTimeout(60_000);
    const { context, page, pageErrors } = await setupContext(browser, {
      htmlResolver: (url) => {
        if (url.pathname.startsWith('/video/BV1p106a0610')) {
          return buildP106VideoHtml({
            videoId: 'BV1p106a0610',
            title: 'P1-06 两层分页与身份样本',
            scenario: 'pagination-identity',
          });
        }
        return null;
      },
    });
    try {
      await page.goto('https://www.bilibili.com/video/BV1p106a0610/', { waitUntil: 'domcontentloaded' });
      const rootMsgs = page.locator('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]');
      await expect(rootMsgs).toHaveCount(5);

      // 1. Unknown total MUST NOT be fabricated as site total (e.g. never "5 / 5")
      const rootBar = page.locator('.im-comments-pagination');
      await expect(rootBar).toHaveAttribute('data-known-total', '');
      await expect(rootBar.locator('.im-pagination-label')).toHaveText('已加载 5 条评论');
      await expect(rootBar.locator('.im-pagination-label')).not.toContainText('/');

      // 2. Duplicate author names, duplicate text, missing rpid, emoji & images, ambiguous guard
      const identityCheck = await page.evaluate(() => {
        const msgs = [...document.querySelectorAll('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]')];
        return msgs.map((el) => ({
          key: el.getAttribute('data-comment-key'),
          rpid: el.getAttribute('data-rpid'),
          confidence: el.getAttribute('data-identity-confidence'),
          emojis: el.getAttribute('data-emojis'),
          photoCount: el.querySelectorAll('.im-msg-photos img').length,
          name: el.querySelector('.im-msg-name')?.textContent?.trim() || '',
          text: el.querySelector('.im-tw-body')?.textContent?.trim() || '',
        }));
      });
      expect(identityCheck).toHaveLength(5);
      // Distinct keys for duplicate author+text with rpid (1001 vs 1002)
      expect(identityCheck[0].rpid).toBe('1001');
      expect(identityCheck[1].rpid).toBe('1002');
      expect(identityCheck[0].key).not.toBe(identityCheck[1].key);
      expect(identityCheck[0].emojis).toContain('[热词系列_妙啊]');
      expect(identityCheck[0].photoCount).toBe(1);
      // Distinct WeakMap host-only keys for duplicate author+text WITHOUT rpid (floor 3 vs floor 4)
      expect(identityCheck[2].rpid).toBe('');
      expect(identityCheck[3].rpid).toBe('');
      expect(identityCheck[2].confidence).toBe('host-only');
      expect(identityCheck[3].confidence).toBe('host-only');
      expect(identityCheck[2].key).not.toBe(identityCheck[3].key);
      // Ambiguous comment marked ambiguous
      expect(identityCheck[4].confidence).toBe('ambiguous');

      // Clicking reply on 2nd rpid-less floor targets ONLY norpid-second (never confused with 1st same-name floor)
      await clickRootReply(rootMsgs.nth(3));
      expect(await page.evaluate(() => window.__fx.replyClicks)).toEqual(['norpid-second']);
      await page.locator('.im-cancel-reply').click();

      // Clicking reply on ambiguous floor refuses delegation (0 additional native clicks)
      await clickRootReply(rootMsgs.nth(4));
      expect(await page.evaluate(() => window.__fx.replyClicks)).toEqual(['norpid-second']);

      // 3. Sub-reply pagination independent flow (normal -> error -> timeout -> retry -> done)
      await rootMsgs.nth(0).locator('.im-comment-replies-link').click();
      const threadPane = page.locator('.im-comment-thread');
      await expect(threadPane).toBeVisible();
      await expect(threadPane.locator('.im-comment-thread-replies .im-msg')).toHaveCount(1);
      await expect(threadPane).toHaveAttribute('data-known-total', '');
      await expect(threadPane.locator('.im-comment-thread-count')).toContainText('已加载 1 条');
      await expect(threadPane.locator('.im-comment-thread-count')).not.toContainText('/');
      await expect(threadPane.locator('.im-comment-quote[data-historical-quote="1"]')).toContainText('回复 @重名用户');

      // Sub Click 1 (normal) + double click while loading -> single in-flight guard (exact 1 native click)
      const subMoreBtn = threadPane.locator('.im-comment-thread-more[data-comment-action="load-more-sub"]');
      await subMoreBtn.click();
      await page.evaluate(() => {
        document.querySelector('.im-comment-thread-more')?.click();
      });
      await expect(threadPane.locator('.im-comment-thread-replies .im-msg')).toHaveCount(2);
      expect(await page.evaluate(() => window.__fx.subLoadClicks)).toBe(1);
      expect(await page.evaluate(() => window.__fx.rootLoadClicks)).toBe(0);

      // Sub Click 2 (error) -> preserves confirmed 2 sub-replies, shows retry
      await threadPane.locator('.im-comment-thread-more[data-comment-action="load-more-sub"]').click();
      await expect(threadPane).toHaveAttribute('data-pagination-status', 'error');
      await expect(threadPane.locator('.im-comment-thread-replies .im-msg')).toHaveCount(2);
      await expect(threadPane.locator('.im-comment-thread-more[data-comment-action="retry-sub"]')).toBeVisible();
      expect(await page.evaluate(() => window.__fx.subLoadClicks)).toBe(2);

      // Sub Click 3 (retry -> timeout) -> preserves confirmed 2 sub-replies, transitions to timeout
      await threadPane.locator('.im-comment-thread-more[data-comment-action="retry-sub"]').click();
      await expect(threadPane).toHaveAttribute('data-pagination-status', 'loading');
      await expect(threadPane).toHaveAttribute('data-pagination-status', 'timeout', { timeout: 8000 });
      await expect(threadPane.locator('.im-comment-thread-replies .im-msg')).toHaveCount(2);
      expect(await page.evaluate(() => window.__fx.subLoadClicks)).toBe(3);

      // Sub Click 4 (retry -> done) -> appends rpid=1103, marks done, exact counts
      await threadPane.locator('.im-comment-thread-more[data-comment-action="retry-sub"]').click();
      await expect(threadPane).toHaveAttribute('data-pagination-status', 'done');
      await expect(threadPane.locator('.im-comment-thread-replies .im-msg')).toHaveCount(3);
      await expect(threadPane.locator('.im-comment-thread-more')).toHaveCount(0);
      expect(await page.evaluate(() => ({
        subClicks: window.__fx.subLoadClicks,
        rootClicks: window.__fx.rootLoadClicks,
        subPg: Object.values(window.__dingbiliP106State().comments.pagination.sub)[0],
      }))).toMatchObject({
        subClicks: 4,
        rootClicks: 0,
        subPg: { status: 'done', loadedCount: 3, knownTotal: null, hasMore: false, actionCount: 4, retryCount: 2 },
      });

      await threadPane.locator('.im-comment-thread-close').click();
      await expect(threadPane).toHaveCount(0);

      // 4. Virtual-scroll DOM recycling: remove Floor 1 from host DOM -> confirmed item preserved (recycled=1)
      expect(await page.evaluate(() => window.__fx.recycleFirstFloor())).toBe(true);
      await page.evaluate(() => window.__fx.triggerMutation());
      await expect.poll(() =>
        page.evaluate(() => window.__dingbiliP106State().comments.recycledCount > 0),
      ).toBe(true);
      await expect(rootMsgs).toHaveCount(5);
      await expect(rootMsgs.nth(0)).toHaveAttribute('data-recycled', '1');
      await expect(rootMsgs.nth(0)).toContainText('完全相同的评论正文');

      // 5. Root pagination independent flow (normal -> error -> timeout -> retry -> done, exact 1 click per action)
      await page.locator('.im-comments-pagination [data-comment-action="load-more-root"]').click();
      // Rapid second click via header expand button while in-flight -> must NOT trigger extra native call
      await page.locator('.im-detail-expand').click({ force: true }).catch(() => {});
      await expect(rootMsgs).toHaveCount(6);
      expect(await page.evaluate(() => window.__fx.rootLoadClicks)).toBe(1);

      // Root Click 2 (error) -> preserves 6 confirmed items (including recycled floor 1)
      await page.locator('.im-comments-pagination [data-comment-action="load-more-root"]').click();
      await expect(page.locator('.im-comments-pagination')).toHaveAttribute('data-pagination-status', 'error');
      await expect(rootMsgs).toHaveCount(6);
      await expect(page.locator('.im-comments-pagination .im-root-retry-btn')).toBeVisible();
      expect(await page.evaluate(() => window.__fx.rootLoadClicks)).toBe(2);

      // Root Click 3 (retry -> timeout) -> preserves 6 confirmed items
      await page.locator('.im-comments-pagination .im-root-retry-btn').click();
      await expect(page.locator('.im-comments-pagination')).toHaveAttribute('data-pagination-status', 'loading');
      await expect(page.locator('.im-comments-pagination')).toHaveAttribute('data-pagination-status', 'timeout', { timeout: 8000 });
      await expect(rootMsgs).toHaveCount(6);
      expect(await page.evaluate(() => window.__fx.rootLoadClicks)).toBe(3);

      // Root Click 4 (retry -> done) -> appends 7th root, marks done, unknown total stays honest
      await page.locator('.im-comments-pagination .im-root-retry-btn').click();
      await expect(page.locator('.im-comments-pagination')).toHaveAttribute('data-pagination-status', 'done');
      await expect(rootMsgs).toHaveCount(7);
      await expect(page.locator('.im-comments-pagination .im-pagination-label')).toHaveText('已加载 7 条评论');
      await expect(page.locator('.im-comments-pagination button')).toHaveCount(0);

      const finalMainPg = await page.evaluate(() => ({
        rootClicks: window.__fx.rootLoadClicks,
        mainPg: window.__dingbiliP106State().comments.pagination.main,
      }));
      expect(finalMainPg).toMatchObject({
        rootClicks: 4,
        mainPg: { status: 'done', loadedCount: 7, knownTotal: null, hasMore: false, actionCount: 4, retryCount: 2 },
      });

      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('A06.2 x F1-F4: rapid select/cancel zero residual & zero listener growth, historical quote & draft preservation, cross-video & exit stale callback discard, and F1-F4 recovery', async ({ browser }) => {
    const { context, page, pageErrors } = await setupContext(browser, {
      htmlResolver: (url) => {
        if (url.pathname.startsWith('/video/BV1p106vidA0')) {
          return buildP106VideoHtml({
            videoId: 'BV1p106vidA0',
            title: 'P1-06 视频甲标题',
            scenario: 'race-video-a',
          });
        }
        if (url.pathname.startsWith('/video/BV1p106vidB0')) {
          return buildP106VideoHtml({
            videoId: 'BV1p106vidB0',
            title: 'P1-06 视频乙标题',
            scenario: 'race-video-b',
          });
        }
        return null;
      },
    });
    try {
      await page.goto('https://www.bilibili.com/video/BV1p106vidA0/', { waitUntil: 'domcontentloaded' });
      const rootMsg = page.locator('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]').first();
      await expect(rootMsg).toBeVisible();

      // Enter unique top-level draft in Video A and verify native input listener responds once
      await page.evaluate(() => {
        const host = window.__fx.origComments;
        const ta = host.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box').shadowRoot.querySelector('textarea');
        ta.value = '视频甲唯一草稿-A062';
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      });
      expect(await page.evaluate(() => window.__fx.nativeHostInputEvents)).toBe(1);

      // Open thread drawer to access sub-reply and verify historical quote
      await rootMsg.locator('.im-comment-replies-link').click();
      const threadPane = page.locator('.im-comment-thread');
      await expect(threadPane.locator('.im-comment-quote[data-historical-quote="1"]')).toContainText('回复 @作者甲');

      // Rapid select -> cancel -> select -> cancel -> select -> cancel
      const subReplyBtn = threadPane.locator('.im-comment-thread-replies .im-msg').first().locator('.im-inline-reply[data-action="native-reply"]');

      await clickRootReply(rootMsg);
      await expect(page.locator('.im-native-comment-caption span')).toHaveText('回复 作者甲');
      await page.locator('.im-cancel-reply').click();
      await expect(page.locator('.im-native-comment-caption span')).toHaveText('评论到当前视频');
      const listenerBaseline = await page.evaluate(() => window.__dingbiliP106State().editor.editorListenerCount);

      for (let i = 0; i < 3; i += 1) {
        await subReplyBtn.click();
        await expect(page.locator('.im-native-comment-caption span')).toHaveText('回复 作者乙');
        await page.locator('.im-cancel-reply').click();
        await expect(page.locator('.im-native-comment-caption span')).toHaveText('评论到当前视频');
      }

      const afterRapid = await page.evaluate(() => {
        const host = window.__fx.origComments;
        const ta = host.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box').shadowRoot.querySelector('textarea');
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        const residualHost = [
          host.getAttribute('data-bilishu-reply'),
          host.getAttribute('data-dingbili-reply'),
        ].filter(Boolean).length;
        const residualThreads = host.shadowRoot.querySelectorAll('[data-bilishu-active-reply],[data-dingbili-active-reply]').length;
        const p106 = window.__dingbiliP106State();
        return {
          residualHost,
          residualThreads,
          targetListenerCount: p106.editor.targetListenerCount,
          editorListenerCount: p106.editor.editorListenerCount,
          hasActiveTarget: p106.editor.nativeState.hasActiveTarget,
          draft: ta.value,
          nativeHostInputEvents: window.__fx.nativeHostInputEvents,
        };
      });
      expect(afterRapid).toEqual({
        residualHost: 0,
        residualThreads: 0,
        targetListenerCount: 0,
        editorListenerCount: listenerBaseline,
        hasActiveTarget: false,
        draft: '视频甲唯一草稿-A062',
        nativeHostInputEvents: 2,
      });
      // Historical quote inside floor MUST survive rapid cancel cycles
      await expect(threadPane.locator('.im-comment-quote[data-historical-quote="1"]')).toContainText('回复 @作者甲');

      // Delayed Video A floor load resolving AFTER SPA switch to Video B -> 0 mutation on Video B
      await threadPane.locator('.im-comment-thread-more[data-comment-action="load-more-sub"]').click();
      await expect(threadPane).toHaveAttribute('data-pagination-status', 'loading');

      // Immediately switch SPA from Video A -> Video B before the 380ms Video A response arrives
      await page.evaluate(() => window.__fx.swapToVideoB());
      await expect(page.locator('.im-detail-view .im-thread-pin')).toContainText('P1-06 视频乙标题');
      await expect(page.locator('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]')).toHaveCount(1);
      await expect(page.locator('.im-detail-view .im-detail-body')).toContainText('视频乙独立主楼正文');

      // Wait past Video A delayed callback (380ms)
      await page.waitForTimeout(550);
      const videoBAfterStale = await page.evaluate(() => {
        const p106 = window.__dingbiliP106State();
        const bHost = window.__fx.videoBComments;
        const bTa = bHost.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box').shadowRoot.querySelector('textarea');
        const bodyText = document.querySelector('.im-detail-body')?.textContent || '';
        return {
          activeVideoId: p106.comments.activeVideoId,
          rootCount: p106.comments.rootCount,
          staleDiscardCount: p106.comments.metrics.staleCallbackDiscardCount,
          hasStaleText: bodyText.includes('迟到脏数据'),
          bDraft: bTa.value,
          hasActiveTarget: p106.editor.nativeState.hasActiveTarget,
          threadOpen: document.querySelectorAll('.im-comment-thread').length,
        };
      });
      expect(videoBAfterStale.activeVideoId).toBe('BV1p106vidB0');
      expect(videoBAfterStale.rootCount).toBe(1);
      expect(videoBAfterStale.staleDiscardCount).toBeGreaterThanOrEqual(1);
      expect(videoBAfterStale.hasStaleText).toBe(false);
      expect(videoBAfterStale.bDraft).toBe('');
      expect(videoBAfterStale.hasActiveTarget).toBe(false);
      expect(videoBAfterStale.threadOpen).toBe(0);

      // F1: Reload Video A, open delayed floor load + select reply, then replaceState to /unsupported -> clean exit & delayed callback causes 0 mutation
      await page.goto('https://www.bilibili.com/video/BV1p106vidA0/', { waitUntil: 'domcontentloaded' });
      const f1Root = page.locator('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]').first();
      await f1Root.locator('.im-comment-replies-link').click();
      await clickRootReply(f1Root);
      await expect(page.locator('.im-native-comment-caption span')).toHaveText('回复 作者甲');
      await page.locator('.im-comment-thread .im-comment-thread-more[data-comment-action="load-more-sub"]').click();
      await page.evaluate(() => {
        const host = window.__fx.origComments;
        const ta = host.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box').shadowRoot.querySelector('textarea');
        ta.value = 'F1同页草稿保留';
        history.replaceState({ route: 'unsupported' }, '', '/unsupported');
      });
      await expect(page.locator('.im-chat-panel')).toHaveCount(0);
      await page.waitForTimeout(500);
      const f1Native = await page.evaluate(() => {
        const host = window.__fx.origComments;
        const ta = host.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box').shadowRoot.querySelector('textarea');
        return {
          shells: document.querySelectorAll('.im-chat-panel').length,
          sameHost: document.querySelector('bili-comments') === host,
          parentId: host.parentElement?.id || '',
          beforeSib: host.nextElementSibling?.id === 'comment-sibling',
          hostReply: host.getAttribute('data-bilishu-reply') || host.getAttribute('data-dingbili-reply'),
          threadReply: host.shadowRoot.querySelectorAll('[data-bilishu-active-reply],[data-dingbili-active-reply]').length,
          draft: ta.value,
        };
      });
      expect(f1Native).toEqual({
        shells: 0,
        sameHost: true,
        parentId: 'comment-origin',
        beforeSib: true,
        hostReply: null,
        threadReply: 0,
        draft: 'F1同页草稿保留',
      });

      // F2: Full reload in IM mode clears active reply target cleanly; native mode reload stays native
      await page.goto('https://www.bilibili.com/video/BV1p106vidA0/', { waitUntil: 'domcontentloaded' });
      await clickRootReply(page.locator('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]').first());
      await expect(page.locator('.im-native-comment-caption span')).toHaveText('回复 作者甲');
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-chat-panel')).toHaveCount(1);
      await expect(page.locator('.im-native-comment-caption span')).toHaveText('评论到当前视频');
      expect(await page.evaluate(() => window.__dingbiliP106State().editor.nativeState.hasActiveTarget)).toBe(false);

      // F3: Browser back & forward + pageshow.persisted BFCache event
      await page.goto('https://www.bilibili.com/unsupported', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-chat-panel')).toHaveCount(0);
      await page.goBack({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-chat-panel')).toHaveCount(1);
      await expect(page.locator('.im-native-comment-caption span')).toHaveText('评论到当前视频');
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      await expect(page.locator('.im-chat-panel')).toHaveCount(1);
      await page.goForward({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-chat-panel')).toHaveCount(0);
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      await expect(page.locator('.im-chat-panel')).toHaveCount(0);

      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }

    // F4: Cold start in fresh context -> clean default state, 0 residual reply targets or leaked drafts
    const cold = await setupContext(browser, {
      htmlResolver: (url) => {
        if (url.pathname.startsWith('/video/BV1p106vidA0')) {
          return buildP106VideoHtml({
            videoId: 'BV1p106vidA0',
            title: 'P1-06 视频甲标题',
            scenario: 'race-video-a',
          });
        }
        return null;
      },
    });
    try {
      await cold.page.goto('https://www.bilibili.com/video/BV1p106vidA0/', { waitUntil: 'domcontentloaded' });
      await expect(cold.page.locator('.im-chat-panel')).toHaveCount(1);
      await expect(cold.page.locator('.im-native-comment-caption span')).toHaveText('评论到当前视频');
      const coldState = await cold.page.evaluate(() => {
        const host = window.__fx.origComments;
        const ta = host.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box').shadowRoot.querySelector('textarea');
        return {
          draft: ta.value,
          hasActiveTarget: window.__dingbiliP106State().editor.nativeState.hasActiveTarget,
          hostMarkers: [host.getAttribute('data-bilishu-reply'), host.getAttribute('data-dingbili-reply')].filter(Boolean).length,
        };
      });
      expect(coldState).toEqual({ draft: '', hasActiveTarget: false, hostMarkers: 0 });
      expect(cold.pageErrors).toEqual([]);
    } finally {
      await cold.context.close();
    }
  });

  test('A06.3: synthetic 3-stage public publish delegation (top-level, sub-reply, post-cancel top-level, rejection/failure never confirmed, retry, unconfirmable cancel blocked)', async ({ browser }) => {
    const { context, page, pageErrors } = await setupContext(browser, {
      htmlResolver: () =>
        buildP106VideoHtml({
          videoId: 'BV1p106pub00',
          title: 'P1-06 公开交互委托样本',
          scenario: 'publish-3stage',
          editorMode: 'dual-box',
        }),
    });
    try {
      await page.goto('https://www.bilibili.com/video/BV1p106pub00/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]')).toHaveCount(1);

      // 1. Top-level publish
      await page.evaluate(() => {
        const box = window.__fx.origComments.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box');
        box.shadowRoot.querySelector('textarea').value = '顶层公开发表样本';
        box.shadowRoot.querySelector('#pub button').click();
      });
      await expect(page.locator('.im-native-publish-status')).toHaveAttribute('data-publish-status', 'confirmed');
      await expect(page.locator('.im-native-publish-status')).toContainText('原站已确认发表顶层评论');
      expect(await page.evaluate(() => ({
        published: window.__fx.publishedTargets.at(-1),
        result: window.__dingbiliP106State().comments.lastPublishResult,
      }))).toMatchObject({
        published: { mode: 'top-level', targetRpid: '', isTopLevel: true, text: '顶层公开发表样本' },
        result: { enteredEditor: true, clickedNativeAction: true, siteConfirmedPublish: 'confirmed', isTopLevel: true, targetRpid: '' },
      });

      // 2. Sub-reply publish (targetRpid = '402')
      await page.locator('.im-comment-replies-link').first().click();
      await page.locator('.im-comment-thread .im-comment-thread-replies .im-msg').first().locator('.im-inline-reply[data-action="native-reply"]').click();
      await expect(page.locator('.im-native-comment-caption span')).toHaveText('回复 发评目标子楼');
      await page.evaluate(() => {
        const thread = window.__fx.origComments.shadowRoot.querySelector('bili-comment-thread-renderer');
        const inlineBox = thread.shadowRoot.querySelector('#reply-container bili-comment-box');
        inlineBox.shadowRoot.querySelector('textarea').value = '子楼回复发表样本';
        inlineBox.shadowRoot.querySelector('#pub button').click();
      });
      await expect(page.locator('.im-native-publish-status')).toHaveAttribute('data-publish-status', 'confirmed');
      await expect(page.locator('.im-native-publish-status')).toContainText('原站已确认发表回复');
      expect(await page.evaluate(() => ({
        published: window.__fx.publishedTargets.at(-1),
        result: window.__dingbiliP106State().comments.lastPublishResult,
      }))).toMatchObject({
        published: { mode: 'inline-reply', targetRpid: '402', isTopLevel: false, text: '子楼回复发表样本' },
        result: { enteredEditor: true, clickedNativeAction: true, siteConfirmedPublish: 'confirmed', isTopLevel: false, targetRpid: '402' },
      });

      // 3. Post-cancel top-level publish -> 0 wrong recipient floor
      await page.locator('.im-cancel-reply').click();
      await expect(page.locator('.im-native-comment-caption span')).toHaveText('评论到当前视频');
      await page.evaluate(() => {
        const box = window.__fx.origComments.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box');
        box.shadowRoot.querySelector('textarea').value = '取消后顶层发表样本';
        box.shadowRoot.querySelector('#pub button').click();
      });
      await expect(page.locator('.im-native-publish-status')).toHaveAttribute('data-publish-status', 'confirmed');
      expect(await page.evaluate(() => window.__fx.publishedTargets.at(-1))).toMatchObject({
        mode: 'top-level',
        targetRpid: '',
        isTopLevel: true,
        text: '取消后顶层发表样本',
      });

      // 4. Host rejection -> NEVER shows published -> Retry succeeds
      await page.evaluate(() => {
        window.__fx.publishPlan.push(
          { status: 'rejected', reason: 'spam-filter' },
          { status: 'confirmed', reason: '' },
        );
        const box = window.__fx.origComments.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box');
        box.shadowRoot.querySelector('textarea').value = '被拒绝后重试样本';
        box.shadowRoot.querySelector('#pub button').click();
      });
      await expect(page.locator('.im-native-publish-status')).toHaveAttribute('data-publish-status', 'rejected');
      await expect(page.locator('.im-native-publish-status')).toContainText('未发布');
      await expect(page.locator('.im-native-publish-status')).not.toContainText('已确认');
      const countBeforeRetry = await page.evaluate(() => window.__fx.publishedTargets.length);
      await page.locator('.im-publish-retry-btn').click();
      await expect(page.locator('.im-native-publish-status')).toHaveAttribute('data-publish-status', 'confirmed');
      expect(await page.evaluate(() => window.__fx.publishedTargets.length)).toBe(countBeforeRetry + 1);

      // 5. Async host failure (pending -> failed) -> NEVER shows published -> Retry succeeds
      await page.evaluate(() => {
        window.__fx.publishPlan.push(
          { asyncMs: 120, status: 'failed', reason: 'net-timeout' },
          { status: 'confirmed', reason: '' },
        );
        const box = window.__fx.origComments.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box');
        box.shadowRoot.querySelector('textarea').value = '异步失败重试样本';
        box.shadowRoot.querySelector('#pub button').click();
      });
      await expect(page.locator('.im-native-publish-status')).toHaveAttribute('data-publish-status', 'failed');
      await expect(page.locator('.im-native-publish-status')).toContainText('未发布');
      await page.locator('.im-publish-retry-btn').click();
      await expect(page.locator('.im-native-publish-status')).toHaveAttribute('data-publish-status', 'confirmed');

      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }

    // 6. Unconfirmable cancel blocks skin send (0 native publish clicks)
    const sticky = await setupContext(browser, {
      htmlResolver: () =>
        buildP106VideoHtml({
          videoId: 'BV1p106stk00',
          title: 'P1-06 不可确认取消样本',
          scenario: 'publish-3stage',
          editorMode: 'unconfirmable-sticky',
        }),
    });
    try {
      await sticky.page.goto('https://www.bilibili.com/video/BV1p106stk00/', { waitUntil: 'domcontentloaded' });
      await clickRootReply(sticky.page.locator('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]').first());
      await sticky.page.locator('.im-cancel-reply').click();
      await expect(sticky.page.locator('.im-native-comment-warning [data-act="comment-cancel-fallback"]')).toBeVisible();

      await sticky.page.evaluate(() => {
        const box = window.__fx.origComments.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box');
        box.shadowRoot.querySelector('textarea').value = '不应发出的草稿';
        box.shadowRoot.querySelector('#pub button').click();
      });
      await expect(sticky.page.locator('.im-native-publish-status')).toHaveAttribute('data-publish-status', 'blocked');
      const blockedCheck = await sticky.page.evaluate(() => ({
        publishClicks: window.__fx.publishedTargets.length,
        lastPublishResult: window.__dingbiliP106State().comments.lastPublishResult,
      }));
      expect(blockedCheck.publishClicks).toBe(0);
      expect(blockedCheck.lastPublishResult).toMatchObject({
        clickedNativeAction: false,
        siteConfirmedPublish: 'blocked',
      });
      expect(sticky.pageErrors).toEqual([]);
    } finally {
      await sticky.context.close();
    }
  });

  test('A06.4: persistent 16-colleague local chat, origin/profile isolation, 100-msg eviction, 5000 UTF-16 truncation, empty/IME guards, local badge & zero public writes', async ({ browser }) => {
    const profile1 = await setupContext(browser);
    try {
      await profile1.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await expect(profile1.page.locator('.im-chat-panel')).toBeVisible();

      // Verify all 16 colleagues exist in list
      for (let i = 0; i < 16; i += 1) {
        await expect(profile1.page.locator(`[data-id="fake:${i}"]`).first()).toBeVisible();
      }

      // Send distinct tokens to fake:0, fake:1, and fake:15
      const sendToColleague = async (page, id, text) => {
        await page.locator(`[data-id="${id}"]`).first().click();
        await expect(page.locator(`.im-colleague-view[data-id="${id}"]`)).toBeVisible();
        await page.locator('.im-colleague-compose textarea').fill(text);
        await page.locator('.im-colleague-compose button[type="submit"]').click();
      };

      await sendToColleague(profile1.page, 'fake:0', '同事0专属标记-A064');
      await expect(profile1.page.locator('.im-colleague-view header .im-local-badge[data-local-simulated="1"]')).toBeVisible();
      await expect(profile1.page.locator('.im-colleague-message.me .im-local-badge[data-local-simulated="1"]')).toHaveCount(1);

      await sendToColleague(profile1.page, 'fake:1', '同事1专属标记-A064');
      await sendToColleague(profile1.page, 'fake:15', '同事15专属标记-A064');

      // Isolation check across colleagues (fake:2..14 have 0 user messages)
      await profile1.page.locator('[data-id="fake:5"]').first().click();
      await expect(profile1.page.locator('.im-colleague-view[data-id="fake:5"]')).toBeVisible();
      await expect(profile1.page.locator('.im-colleague-message.me')).toHaveCount(0);

      // Empty message + IME composition Enter guard on fake:2
      await profile1.page.locator('[data-id="fake:2"]').first().click();
      await expect(profile1.page.locator('.im-colleague-view[data-id="fake:2"]')).toBeVisible();
      await profile1.page.locator('.im-colleague-compose textarea').fill('   \n\t   ');
      await profile1.page.locator('.im-colleague-compose button[type="submit"]').click();
      await expect(profile1.page.locator('.im-colleague-message.me')).toHaveCount(0);

      await profile1.page.evaluate(() => {
        const ta = document.querySelector('.im-colleague-compose textarea');
        ta.value = '中文合成阶段不应提交';
        ta.dispatchEvent(new CompositionEvent('compositionstart', { data: '中' }));
        ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, keyCode: 229, bubbles: true, cancelable: true }));
      });
      await expect(profile1.page.locator('.im-colleague-message.me')).toHaveCount(0);

      await profile1.page.evaluate(() => {
        const ta = document.querySelector('.im-colleague-compose textarea');
        ta.dispatchEvent(new CompositionEvent('compositionend', { data: '中文合成阶段不应提交' }));
        ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: false, bubbles: true, cancelable: true }));
      });
      await expect(profile1.page.locator('.im-colleague-message.me')).toHaveCount(1);
      await expect(profile1.page.locator('.im-colleague-message.me .im-colleague-bubble')).toHaveText('中文合成阶段不应提交');

      // 101st eviction + >5000 UTF-16 truncation (with surrogate pair boundary check)
      await profile1.page.evaluate(() => {
        const form = document.querySelector('.im-colleague-compose');
        const ta = form.querySelector('textarea');
        for (let i = 1; i <= 99; i += 1) {
          ta.value = 'bound-msg-' + i;
          form.requestSubmit();
        }
        // Total now 100 (1 IME msg + 99 bound msgs). Sending 101st evicts IME msg & truncates >5000 UTF-16 without splitting surrogate pair
        ta.value = 'A'.repeat(4999) + '😀😀';
        form.requestSubmit();
      });
      const boundStats = await profile1.page.evaluate(() => {
        const bubbles = [...document.querySelectorAll('.im-colleague-message.me .im-colleague-bubble')];
        const last = bubbles.at(-1)?.textContent || '';
        const lastCharCode = last.charCodeAt(last.length - 1);
        const endsWithLoneHighSurrogate = lastCharCode >= 0xd800 && lastCharCode <= 0xdbff;
        return {
          count: bubbles.length,
          firstText: bubbles[0]?.textContent || '',
          lastLen: last.length,
          endsWithLoneHighSurrogate,
        };
      });
      expect(boundStats).toEqual({
        count: 100,
        firstText: 'bound-msg-1',
        lastLen: 4999,
        endsWithLoneHighSurrogate: false,
      });

      // Reload & reopen in a brand-new tab of same profile -> all messages persist cleanly with 0 preset duplication
      await profile1.page.reload({ waitUntil: 'domcontentloaded' });
      await profile1.page.locator('[data-id="fake:0"]').first().click();
      await expect(profile1.page.locator('.im-colleague-message[data-preset="1"]')).toHaveCount(1);
      await expect(profile1.page.locator('.im-colleague-message.me .im-colleague-bubble')).toHaveText(['同事0专属标记-A064']);

      await profile1.page.close();
      const reopenedTab = await profile1.context.newPage();
      const tabErrors = [];
      reopenedTab.on('pageerror', (e) => tabErrors.push(String(e)));
      await reopenedTab.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await reopenedTab.locator('[data-id="fake:1"]').first().click();
      await expect(reopenedTab.locator('.im-colleague-message[data-preset="1"]')).toHaveCount(1);
      await expect(reopenedTab.locator('.im-colleague-message.me .im-colleague-bubble')).toHaveText(['同事1专属标记-A064']);
      await reopenedTab.locator('[data-id="fake:15"]').first().click();
      await expect(reopenedTab.locator('.im-colleague-message.me .im-colleague-bubble')).toHaveText(['同事15专属标记-A064']);
      await reopenedTab.locator('[data-id="fake:2"]').first().click();
      await expect(reopenedTab.locator('.im-colleague-message.me')).toHaveCount(100);

      // Verify 0 public writes triggered & public comments on video page NEVER leak into colleague localStorage
      await reopenedTab.goto('https://www.bilibili.com/video/BV1ab1234567/', { waitUntil: 'domcontentloaded' });
      await expect(reopenedTab.locator('.im-msg[data-comment="true"]')).toHaveCount(1);
      const leakCheck = await reopenedTab.evaluate(() => {
        const p106 = window.__dingbiliP106State();
        const vchatValues = [];
        for (let i = 0; i < localStorage.length; i += 1) {
          const k = localStorage.key(i);
          if (k && k.startsWith('dingbili-vchat-v1:')) {
            vchatValues.push(localStorage.getItem(k) || '');
          }
        }
        const joined = vchatValues.join('\n');
        return {
          publicWriteCount: p106.comments.publicWriteCount,
          publicWriteByLocal: p106.virtualChat.publicWriteTriggeredByLocalChat,
          fixturePublishClicks: window.__fixture?.publishClicks ?? 0,
          leaksPublicComment: joined.includes('一级样本') || joined.includes('样本甲'),
        };
      });
      expect(leakCheck).toEqual({
        publicWriteCount: 0,
        publicWriteByLocal: 0,
        fixturePublishClicks: 0,
        leaksPublicComment: false,
      });

      // Cross-origin isolation: search.bilibili.com in SAME profile MUST NOT read www colleague messages
      await reopenedTab.goto('https://search.bilibili.com/all?keyword=%E9%9F%B3%E4%B9%90', { waitUntil: 'domcontentloaded' });
      await expect(reopenedTab.locator('.im-search-view')).toBeVisible();
      await reopenedTab.locator('[data-search-close]').click();
      await reopenedTab.locator('[data-id="fake:0"]').first().click();
      await expect(reopenedTab.locator('.im-colleague-view[data-id="fake:0"]')).toBeVisible();
      await expect(reopenedTab.locator('.im-colleague-message.me')).toHaveCount(0);

      expect(profile1.pageErrors).toEqual([]);
      expect(tabErrors).toEqual([]);
    } finally {
      await profile1.context.close();
    }

    // Separate browser context/profile isolation: www.bilibili.com MUST NOT read Profile 1 messages
    const profile2 = await setupContext(browser);
    try {
      await profile2.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await profile2.page.locator('[data-id="fake:0"]').first().click();
      await expect(profile2.page.locator('.im-colleague-view[data-id="fake:0"]')).toBeVisible();
      await expect(profile2.page.locator('.im-colleague-message.me')).toHaveCount(0);
      expect(profile2.pageErrors).toEqual([]);
    } finally {
      await profile2.context.close();
    }
  });

  test('A06.5: multi-tab concurrency + full persistent browser restart, QuotaExceeded/unavailable memory-only degradation, and colleague chat zero-interference with real comment draft', async ({ browser }, testInfo) => {
    // 1. Multi-tab concurrent append + full persistent browser close & reopen
    const tmpProfileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dingbili-p106-a065-'));
    const channel = testInfo.project.use.channel || 'chrome';
    const attachRoutesAndScript = async (ctx) => {
      await ctx.route('**/*', async (route) => {
        const req = route.request();
        if (req.resourceType() === 'document') {
          await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FIXTURES.home });
          return;
        }
        await route.abort('blockedbyclient');
      });
      await ctx.addInitScript({ content: DIST_SOURCE });
    };

    try {
      const ctx1 = await browser.browserType().launchPersistentContext(tmpProfileDir, {
        channel,
        headless: true,
        viewport: { width: 1440, height: 900 },
      });
      const errors1 = [];
      try {
        await attachRoutesAndScript(ctx1);
        const tab1 = await ctx1.newPage();
        const tab2 = await ctx1.newPage();
        tab1.on('pageerror', (e) => errors1.push(String(e)));
        tab2.on('pageerror', (e) => errors1.push(String(e)));

        await tab1.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await tab2.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });

        await tab1.locator('[data-id="fake:3"]').first().click();
        await tab2.locator('[data-id="fake:3"]').first().click();
        await expect(tab1.locator('.im-colleague-view[data-id="fake:3"]')).toBeVisible();
        await expect(tab2.locator('.im-colleague-view[data-id="fake:3"]')).toBeVisible();

        // Tab 1 appends Alpha; Tab 2 appends Beta concurrently on same origin & colleague
        await tab1.locator('.im-colleague-compose textarea').fill('并发双标签-Tab1-Alpha');
        await tab1.locator('.im-colleague-compose button[type="submit"]').click();
        await tab2.locator('.im-colleague-compose textarea').fill('并发双标签-Tab2-Beta');
        await tab2.locator('.im-colleague-compose button[type="submit"]').click();

        // Both tabs confirm persisted write and reflect BOTH messages via storage sync
        await expect.poll(() =>
          tab1.evaluate(() => [...document.querySelectorAll('.im-colleague-message.me .im-colleague-bubble')].map((b) => b.textContent)),
        ).toEqual(['并发双标签-Tab1-Alpha', '并发双标签-Tab2-Beta']);
        await expect.poll(() =>
          tab2.evaluate(() => [...document.querySelectorAll('.im-colleague-message.me .im-colleague-bubble')].map((b) => b.textContent)),
        ).toEqual(['并发双标签-Tab1-Alpha', '并发双标签-Tab2-Beta']);

        expect(await tab1.evaluate(() => window.__dingbiliP106State().virtualChat.lastLocalSendResult?.persisted)).toBe(true);
        expect(await tab2.evaluate(() => window.__dingbiliP106State().virtualChat.lastLocalSendResult?.persisted)).toBe(true);
        expect(errors1).toEqual([]);
      } finally {
        await ctx1.close();
      }

      // Cold restart persistent browser context on same profile directory
      const ctx2 = await browser.browserType().launchPersistentContext(tmpProfileDir, {
        channel,
        headless: true,
        viewport: { width: 1440, height: 900 },
      });
      const errors2 = [];
      try {
        await attachRoutesAndScript(ctx2);
        const pageAfterRestart = await ctx2.newPage();
        pageAfterRestart.on('pageerror', (e) => errors2.push(String(e)));
        await pageAfterRestart.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
        await pageAfterRestart.locator('[data-id="fake:3"]').first().click();
        await expect(pageAfterRestart.locator('.im-colleague-view[data-id="fake:3"]')).toBeVisible();

        const restarted = await pageAfterRestart.evaluate(() => ({
          presetCount: document.querySelectorAll('.im-colleague-message[data-preset="1"]').length,
          meTexts: [...document.querySelectorAll('.im-colleague-message.me .im-colleague-bubble')].map((b) => b.textContent),
        }));
        expect(restarted).toEqual({
          presetCount: 1,
          meTexts: ['并发双标签-Tab1-Alpha', '并发双标签-Tab2-Beta'],
        });
        expect(errors2).toEqual([]);
      } finally {
        await ctx2.close();
      }
    } finally {
      fs.rmSync(tmpProfileDir, { recursive: true, force: true });
    }

    // 2. Simulated QuotaExceededError degradation -> honest memory-only banner & chat still works
    const quotaCtx = await setupContext(browser, {
      preInitScript: `
        (() => {
          const origSetItem = Storage.prototype.setItem;
          Storage.prototype.setItem = function patchedSetItem(k, v) {
            if (String(k).startsWith('dingbili-vchat-v1:')) {
              const err = new DOMException('Quota exceeded', 'QuotaExceededError');
              throw err;
            }
            return origSetItem.call(this, k, v);
          };
        })();
      `,
    });
    try {
      await quotaCtx.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await quotaCtx.page.locator('[data-id="fake:0"]').first().click();
      await quotaCtx.page.locator('.im-colleague-compose textarea').fill('配额已满降级内存消息');
      await quotaCtx.page.locator('.im-colleague-compose button[type="submit"]').click();

      const banner = quotaCtx.page.locator('.im-colleague-storage-banner');
      await expect(banner).toBeVisible();
      await expect(banner).toHaveAttribute('data-storage-status', 'memory-only');
      await expect(banner).toHaveAttribute('data-storage-reason', 'quota-exceeded');
      await expect(banner).toContainText('仅在本次页面内存可见');
      await expect(quotaCtx.page.locator('.im-colleague-message.me .im-colleague-bubble')).toHaveText(['配额已满降级内存消息']);
      expect(await quotaCtx.page.evaluate(() => window.__dingbiliP106State().virtualChat.lastLocalSendResult)).toMatchObject({
        persisted: false,
        storageStatus: 'memory-only',
        reason: 'quota-exceeded',
      });
      expect(quotaCtx.pageErrors).toEqual([]);
    } finally {
      await quotaCtx.context.close();
    }

    // 3. Simulated unavailable storage (SecurityError) -> memory-only degradation banner & chat works
    const unavailCtx = await setupContext(browser, {
      preInitScript: `
        (() => {
          const origGetItem = Storage.prototype.getItem;
          const origSetItem = Storage.prototype.setItem;
          Storage.prototype.getItem = function patchedGetItem(k) {
            if (String(k).startsWith('dingbili-vchat-v1:')) {
              throw new DOMException('Storage disabled', 'SecurityError');
            }
            return origGetItem.call(this, k);
          };
          Storage.prototype.setItem = function patchedSetItem(k, v) {
            if (String(k).startsWith('dingbili-vchat-v1:')) {
              throw new DOMException('Storage disabled', 'SecurityError');
            }
            return origSetItem.call(this, k, v);
          };
        })();
      `,
    });
    try {
      await unavailCtx.page.goto('https://www.bilibili.com/', { waitUntil: 'domcontentloaded' });
      await unavailCtx.page.locator('[data-id="fake:1"]').first().click();
      const banner = unavailCtx.page.locator('.im-colleague-storage-banner');
      await expect(banner).toBeVisible();
      await expect(banner).toHaveAttribute('data-storage-status', 'memory-only');
      await unavailCtx.page.locator('.im-colleague-compose textarea').fill('存储不可用降级内存消息');
      await unavailCtx.page.locator('.im-colleague-compose button[type="submit"]').click();
      await expect(unavailCtx.page.locator('.im-colleague-message.me .im-colleague-bubble')).toHaveText(['存储不可用降级内存消息']);
      expect(unavailCtx.pageErrors).toEqual([]);
    } finally {
      await unavailCtx.context.close();
    }

    // 4. Switching to colleague while real comment draft & reply target exist -> leaves real draft/target untouched & 0 public writes
    const isoCtx = await setupContext(browser, {
      htmlResolver: () =>
        buildP106VideoHtml({
          videoId: 'BV1p106iso00',
          title: 'P1-06 同事隔离视频',
          scenario: 'colleague-isolation',
        }),
    });
    try {
      await isoCtx.page.goto('https://www.bilibili.com/video/BV1p106iso00/', { waitUntil: 'domcontentloaded' });
      await expect(isoCtx.page.locator('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]')).toHaveCount(1);

      // Set top-level draft, select reply target rpid=501, and set inline reply draft
      await isoCtx.page.evaluate(() => {
        const topTa = window.__fx.origComments.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box').shadowRoot.querySelector('textarea');
        topTa.value = '真实顶层评论草稿-A065';
      });
      await clickRootReply(isoCtx.page.locator('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]').first());
      await expect(isoCtx.page.locator('.im-native-comment-caption span')).toHaveText('回复 隔离作者甲');
      await isoCtx.page.evaluate(() => {
        const thread = window.__fx.origComments.shadowRoot.querySelector('bili-comment-thread-renderer');
        const inlineTa = thread.shadowRoot.querySelector('#reply-container bili-comment-box').shadowRoot.querySelector('textarea');
        inlineTa.value = '真实回复草稿-A065';
      });

      // Open colleague fake:4, send local message, close colleague view
      await isoCtx.page.locator('[data-id="fake:4"]').first().click();
      await expect(isoCtx.page.locator('.im-colleague-view[data-id="fake:4"]')).toBeVisible();
      await isoCtx.page.locator('.im-colleague-compose textarea').fill('切到同事发送的本地消息');
      await isoCtx.page.locator('.im-colleague-compose button[type="submit"]').click();
      await expect(isoCtx.page.locator('.im-colleague-message.me .im-colleague-bubble')).toHaveText(['切到同事发送的本地消息']);
      await isoCtx.page.locator('.im-colleague-close').click();
      await expect(isoCtx.page.locator('.im-colleague-view')).toHaveCount(0);

      // Verify real comment editor draft, reply target, interactivity, and 0 public writes
      await expect(isoCtx.page.locator('.im-native-comment-caption span')).toHaveText('回复 隔离作者甲');
      const afterReturn = await isoCtx.page.evaluate(() => {
        const host = window.__fx.origComments;
        const topTa = host.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box').shadowRoot.querySelector('textarea');
        const thread = host.shadowRoot.querySelector('bili-comment-thread-renderer');
        const inlineTa = thread.shadowRoot.querySelector('#reply-container bili-comment-box').shadowRoot.querySelector('textarea');
        const dock = document.querySelector('.im-native-comment-dock');
        const p106 = window.__dingbiliP106State();
        return {
          topDraft: topTa.value,
          inlineDraft: inlineTa.value,
          dockInert: Boolean(dock?.inert),
          targetRpid: p106.editor.nativeState.targetRpid,
          publishedCount: window.__fx.publishedTargets.length,
          publicWriteCount: p106.comments.publicWriteCount,
          publicWriteByLocal: p106.virtualChat.publicWriteTriggeredByLocalChat,
        };
      });
      expect(afterReturn).toEqual({
        topDraft: '真实顶层评论草稿-A065',
        inlineDraft: '真实回复草稿-A065',
        dockInert: false,
        targetRpid: '501',
        publishedCount: 0,
        publicWriteCount: 0,
        publicWriteByLocal: 0,
      });
      expect(isoCtx.pageErrors).toEqual([]);
    } finally {
      await isoCtx.context.close();
    }
  });
});

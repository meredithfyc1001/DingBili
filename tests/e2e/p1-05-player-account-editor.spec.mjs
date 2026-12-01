import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const fixturesDir = path.join(rootDir, 'tests', 'fixtures');
const distScriptPath = path.join(rootDir, 'dist', 'DingBili.user.js');

const FIXTURES = {
  home: fs.readFileSync(path.join(fixturesDir, 'home-feed.html'), 'utf8'),
  unsupported: fs.readFileSync(path.join(fixturesDir, 'unsupported-page.html'), 'utf8'),
};
const DIST_SOURCE = fs.readFileSync(distScriptPath, 'utf8');

function buildHeaderHtml(headerMode = 'anon-trigger') {
  if (headerMode === 'signed-in') {
    return `<header id="biliMainHeader" class="bili-header">
      <a class="header-avatar-wrap" href="https://space.bilibili.com/424242">
        <img src="https://i0.hdslb.com/bfs/face/sample-up.jpg" alt="" />
        <span class="nickname">受控测试号</span>
      </a>
    </header>`;
  }
  if (headerMode === 'anon-fallback') {
    return `<header id="biliMainHeader" class="bili-header"><span class="bili-logo">B站原版顶部</span></header>`;
  }
  return `<header id="biliMainHeader" class="bili-header">
    <button type="button" class="header-login-entry login-btn">登录</button>
    <div id="native-login-modal" hidden>原站登录弹窗已打开</div>
  </header>`;
}

function buildEnhancedVideoHtml({
  part = '1',
  headerMode = 'anon-trigger',
  editorMode = 'dual-box',
  delayedHosts = false,
  missingPlayer = false,
  delayedHeader = false,
} = {}) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta property="og:image" content="https://i0.hdslb.com/bfs/archive/p105-poster.jpg" />
  <title>P1-05 样本视频 P${part}_哔哩哔哩</title>
  <link rel="icon" id="orig-video" href="data:,native-video-p${part}" />
</head>
<body>
  ${delayedHeader ? '<header id="biliMainHeader" class="bili-header"></header>' : buildHeaderHtml(headerMode)}
  <main id="app">
    <section id="viewbox_report">
      <h1 class="video-title" title="P1-05 样本视频 P${part}">P1-05 样本视频 P${part}</h1>
      <div class="video-info-detail">
        <a class="up-name" href="https://space.bilibili.com/30001">样本详情UP</a>
        <span class="pubdate-text">2026-12-01 09:00:00</span>
        <span class="view-text">2.4万</span>
      </div>
      <div class="video-pod__list">
        <div class="pod-item"><a href="https://www.bilibili.com/video/BV1ab1234567/?p=1"${part === '1' ? ' class="on"' : ''}>第一集</a></div>
        <div class="pod-item"><a href="https://www.bilibili.com/video/BV1ab1234567/?p=2"${part === '2' ? ' class="on"' : ''}>第二集</a></div>
      </div>
    </section>
    <section id="player-origin"></section>
    <section id="comment-origin"></section>
  </main>
  <script>
    (function initP105Fixture() {
      const config = ${JSON.stringify({ editorMode, delayedHosts, missingPlayer })};
      const fx = {
        playCount: 0,
        pauseCount: 0,
        rateClicks: 0,
        fullClicks: 0,
        dmClicks: 0,
        qualityClicks: [],
        muteClicks: 0,
        loginClicks: 0,
        replyClicks: [],
        cancelClicks: 0,
        publishedTargets: [],
        attachHostNodes: null,
        attachSyntheticMedia: null,
        replaceParents: null,
        hydrateHeader: null,
        origPlayer: null,
        origVideo: null,
        origComments: null,
      };

      const loginBtn = document.querySelector('.login-btn');
      if (loginBtn) {
        loginBtn.addEventListener('click', () => {
          fx.loginClicks += 1;
          const m = document.getElementById('native-login-modal');
          if (m) m.hidden = false;
        });
      }

      fx.hydrateHeader = function hydrateHeader() {
        const hdr = document.getElementById('biliMainHeader');
        if (!hdr) return;
        hdr.innerHTML = '<a class="header-avatar-wrap" href="https://space.bilibili.com/424242"><span class="nickname">晚到登录UP</span></a>';
      };

      function buildPlayerDom(suffix = '') {
        const player = document.createElement('div');
        player.id = 'bilibili-player';
        player.setAttribute('data-fx-id', 'player' + (suffix || '-v1'));
        player.setAttribute('style', 'height:188px');

        const container = document.createElement('div');
        container.className = 'bpx-player-container';
        container.setAttribute('data-screen', 'normal');
        container.style.cssText = 'position:relative;width:100%;height:100%;';

        const vid = document.createElement('video');
        vid.id = 'native-video' + suffix;
        vid.muted = true;
        vid.loop = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        vid.width = 96;
        vid.height = 64;
        vid.addEventListener('play', () => { fx.playCount += 1; });
        vid.addEventListener('pause', () => { fx.pauseCount += 1; });

        const dmWrap = document.createElement('div');
        dmWrap.className = 'bpx-danmaku-wrap';
        dmWrap.setAttribute('data-visible', '1');

        const ctrls = document.createElement('div');
        ctrls.className = 'bpx-player-control-wrap';
        ctrls.style.cssText = 'position:absolute;left:0;right:0;bottom:0;z-index:20;display:flex;flex-wrap:wrap;gap:4px;padding:4px;background:rgba(0,0,0,0.75);';

        const btnPlay = document.createElement('button');
        btnPlay.type = 'button';
        btnPlay.className = 'bpx-player-ctrl-play';
        btnPlay.textContent = '播放/暂停';
        btnPlay.addEventListener('click', () => {
          if (vid.paused) vid.play().catch(() => {});
          else vid.pause();
        });

        const btnRate = document.createElement('button');
        btnRate.type = 'button';
        btnRate.className = 'bpx-player-ctrl-playbackrate';
        btnRate.setAttribute('data-rate', '1.5');
        btnRate.textContent = '1.5x';
        btnRate.addEventListener('click', () => {
          fx.rateClicks += 1;
          vid.playbackRate = 1.5;
        });

        const btnFull = document.createElement('button');
        btnFull.type = 'button';
        btnFull.className = 'bpx-player-ctrl-full';
        btnFull.textContent = '全屏';
        btnFull.addEventListener('click', () => {
          fx.fullClicks += 1;
          const next = container.getAttribute('data-screen') === 'full' ? 'normal' : 'full';
          container.setAttribute('data-screen', next);
        });

        const btnDm = document.createElement('button');
        btnDm.type = 'button';
        btnDm.className = 'bpx-player-dm-switch';
        btnDm.setAttribute('aria-pressed', 'true');
        btnDm.textContent = '弹幕';
        btnDm.addEventListener('click', () => {
          fx.dmClicks += 1;
          const next = dmWrap.getAttribute('data-visible') === '1' ? '0' : '1';
          dmWrap.setAttribute('data-visible', next);
          btnDm.setAttribute('aria-pressed', next === '1' ? 'true' : 'false');
        });

        const btnQ1080 = document.createElement('button');
        btnQ1080.type = 'button';
        btnQ1080.className = 'bpx-player-ctrl-quality';
        btnQ1080.setAttribute('data-quality', '1080p');
        btnQ1080.textContent = '1080P';
        btnQ1080.addEventListener('click', () => {
          fx.qualityClicks.push('1080p');
          container.setAttribute('data-quality', '1080p');
        });

        const btnQVip = document.createElement('button');
        btnQVip.type = 'button';
        btnQVip.className = 'bpx-player-ctrl-quality';
        btnQVip.setAttribute('data-quality', '4k-vip');
        btnQVip.textContent = '4K大会员';
        btnQVip.addEventListener('click', () => {
          fx.qualityClicks.push('4k-vip:restricted');
          container.setAttribute('data-quality-restricted', 'login-or-vip');
        });

        const btnMute = document.createElement('button');
        btnMute.type = 'button';
        btnMute.className = 'bpx-player-ctrl-volume';
        btnMute.textContent = '音量';
        btnMute.addEventListener('click', () => {
          fx.muteClicks += 1;
          vid.muted = !vid.muted;
          btnMute.setAttribute('data-muted', vid.muted ? '1' : '0');
        });

        ctrls.append(btnPlay, btnRate, btnFull, btnDm, btnQ1080, btnQVip, btnMute);
        container.append(vid, dmWrap, ctrls);
        player.appendChild(container);
        return { player, vid };
      }

      function buildCommentsDom(suffix = '') {
        const host = document.createElement('bili-comments');
        host.id = 'native-comments' + suffix;
        const sr = host.attachShadow({ mode: 'open' });

        function makeBox({ placeholder = '发一条友善的评论', onPublish, onCancel = null, withCancelBtn = false, cancelBtnHidden = true }) {
          const box = document.createElement('bili-comment-box');
          const bsr = box.attachShadow({ mode: 'open' });
          const body = document.createElement('div');
          body.id = 'body';
          const ta = document.createElement('textarea');
          ta.id = 'editor-textarea';
          ta.placeholder = placeholder;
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
          pubBtn.addEventListener('click', () => onPublish(ta.value));
          pubWrap.appendChild(pubBtn);
          footer.appendChild(pubWrap);

          bsr.append(body, footer);
          return box;
        }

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
              const ta = topBox.shadowRoot.querySelector('textarea');
              ta.placeholder = '发一条友善的评论';
              const pr = topBox.shadowRoot.querySelector('[data-reply-preview]');
              pr.hidden = true;
              pr.textContent = '';
              const cb = topBox.shadowRoot.querySelector('[data-cancel-reply]');
              cb.hidden = true;
            },
            onPublish: (val) => {
              fx.publishedTargets.push({ mode: 'single-box', targetRpid: currentTargetRpid, text: val });
            },
          });
          sr.appendChild(topBox);
        } else {
          const headerRenderer = document.createElement('bili-comments-header-renderer');
          const hsr = headerRenderer.attachShadow({ mode: 'open' });
          topBox = makeBox({
            onPublish: (val) => {
              fx.publishedTargets.push({ mode: 'top-level', targetRpid: '', text: val });
            },
          });
          hsr.appendChild(topBox);
          sr.appendChild(headerRenderer);
        }

        const feed = document.createElement('div');
        feed.id = 'feed';
        function activateThreadReply({ thread, replyContainer, replyBtn, targetRpid, targetName, targetContent }) {
          fx.replyClicks.push(targetRpid);
          if (config.editorMode === 'single-box') {
            currentTargetRpid = targetRpid;
            host.setAttribute('data-reply-rpid', targetRpid);
            topBox.setAttribute('data-reply-rpid', targetRpid);
            topBox.setAttribute('data-reply-target', targetName);
            topBox.shadowRoot.querySelector('textarea').placeholder = '回复 @' + targetName + '：';
            const pr = topBox.shadowRoot.querySelector('[data-reply-preview]');
            pr.textContent = '引用 @' + targetName + '：' + targetContent;
            pr.hidden = false;
            topBox.shadowRoot.querySelector('[data-cancel-reply]').hidden = false;
            return;
          }
          if (config.editorMode === 'unconfirmable-sticky') {
            host.setAttribute('data-reply-rpid', targetRpid);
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
          host.setAttribute('data-reply-rpid', targetRpid);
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
            onPublish: (val) => {
              fx.publishedTargets.push({ mode: 'inline-reply', targetRpid, text: val });
            },
          });
          inlineBox.setAttribute('data-reply-rpid', targetRpid);
          inlineBox.setAttribute('data-reply-target', targetName);
          replyContainer.innerHTML = '';
          replyContainer.appendChild(inlineBox);
        }

        const specs = [
          {
            rpid: '101',
            uname: '作者甲',
            content: '第一条评论正文',
            subs: [{ rpid: '102', uname: '作者乙', content: '回复 @作者甲：楼中楼子回复样本' }],
          },
        ];
        for (const spec of specs) {
          const thread = document.createElement('bili-comment-thread-renderer');
          const tsr = thread.attachShadow({ mode: 'open' });
          const commentEl = document.createElement('bili-comment-renderer');
          commentEl.setAttribute('rpid', spec.rpid);
          const csr = commentEl.attachShadow({ mode: 'open' });
          const nameEl = document.createElement('a');
          nameEl.id = 'user-name';
          nameEl.textContent = spec.uname;
          const bodyEl = document.createElement('div');
          bodyEl.id = 'contents';
          bodyEl.textContent = spec.content;
          const replyBtn = document.createElement('button');
          replyBtn.type = 'button';
          replyBtn.textContent = '回复';

          const replyContainer = document.createElement('div');
          replyContainer.id = 'reply-container';

          replyBtn.addEventListener('click', () => {
            activateThreadReply({
              thread,
              replyContainer,
              replyBtn,
              targetRpid: spec.rpid,
              targetName: spec.uname,
              targetContent: spec.content,
            });
          });
          csr.append(nameEl, bodyEl, replyBtn);

          const repliesWrap = document.createElement('div');
          repliesWrap.id = 'replies';
          for (const sub of spec.subs) {
            const subEl = document.createElement('bili-comment-reply-renderer');
            subEl.setAttribute('rpid', sub.rpid);
            const ssr = subEl.attachShadow({ mode: 'open' });
            const sName = document.createElement('a');
            sName.id = 'user-name';
            sName.textContent = sub.uname;
            const sBody = document.createElement('div');
            sBody.id = 'contents';
            sBody.textContent = sub.content;
            const sBtn = document.createElement('button');
            sBtn.type = 'button';
            sBtn.textContent = '回复';
            sBtn.addEventListener('click', () => {
              activateThreadReply({
                thread,
                replyContainer,
                replyBtn: sBtn,
                targetRpid: sub.rpid,
                targetName: sub.uname,
                targetContent: sub.content,
              });
            });
            ssr.append(sName, sBody, sBtn);
            repliesWrap.appendChild(subEl);
          }

          tsr.append(commentEl, repliesWrap, replyContainer);
          feed.appendChild(thread);
        }
        sr.appendChild(feed);
        return host;
      }

      fx.attachHostNodes = function attachHostNodes({ includePlayer = !config.missingPlayer, includeComments = true } = {}) {
        const playerOrigin = document.getElementById('player-origin');
        const commentOrigin = document.getElementById('comment-origin');
        if (includePlayer && playerOrigin && !document.getElementById('bilibili-player')) {
          const { player, vid } = buildPlayerDom('');
          const sib = document.createElement('div');
          sib.id = 'player-sibling';
          sib.textContent = 'player-sibling';
          playerOrigin.append(player, sib);
          fx.origPlayer = player;
          fx.origVideo = vid;
        }
        if (includeComments && commentOrigin && !document.querySelector('bili-comments')) {
          const host = buildCommentsDom('');
          const sib = document.createElement('div');
          sib.id = 'comment-sibling';
          sib.textContent = 'comment-sibling';
          commentOrigin.append(host, sib);
          fx.origComments = host;
        }
      };

      fx.replaceParents = function replaceParents() {
        const pOrigin = document.getElementById('player-origin');
        if (pOrigin) {
          const nextPOrigin = document.createElement('section');
          nextPOrigin.id = 'player-origin-v2';
          const { player, vid } = buildPlayerDom('-v2');
          nextPOrigin.appendChild(player);
          fx.v2Player = player;
          fx.v2Video = vid;
          pOrigin.replaceWith(nextPOrigin);
        }
        const cOrigin = document.getElementById('comment-origin');
        if (cOrigin) {
          const nextCOrigin = document.createElement('section');
          nextCOrigin.id = 'comment-origin-v2';
          const host = buildCommentsDom('-v2');
          fx.v2Comments = host;
          nextCOrigin.appendChild(host);
          cOrigin.replaceWith(nextCOrigin);
        }
      };

      fx.attachSyntheticMedia = async function attachSyntheticMedia() {
        const video = fx.origVideo;
        if (!video) return null;
        const canvas = document.createElement('canvas');
        canvas.width = 96;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        let frame = 0;
        const draw = () => {
          ctx.fillStyle = frame % 2 === 0 ? '#1677ff' : '#36cfc9';
          ctx.fillRect(0, 0, 96, 64);
          frame += 1;
        };
        draw();
        const timer = setInterval(draw, 50);
        const stream = canvas.captureStream(20);
        const mime = ['video/webm;codecs=vp8', 'video/webm'].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
        if (mime) {
          const chunks = [];
          const rec = new MediaRecorder(stream, { mimeType: mime });
          rec.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
          const done = new Promise((res) => { rec.onstop = res; });
          rec.start(100);
          await new Promise((r) => setTimeout(r, 500));
          rec.stop();
          await done;
          const blob = new Blob(chunks, { type: mime });
          if (blob.size > 0) {
            clearInterval(timer);
            stream.getTracks().forEach((t) => t.stop());
            video.src = URL.createObjectURL(blob);
            video.load();
            return { mode: 'blob', bytes: blob.size };
          }
        }
        video.srcObject = stream;
        return { mode: 'srcObject', bytes: 0 };
      };

      if (!config.delayedHosts) {
        fx.attachHostNodes();
      }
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
      if (!body) {
        if (url.pathname.startsWith('/video/')) {
          body = buildEnhancedVideoHtml({ part: url.searchParams.get('p') || '1' });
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

test.describe('P1-05 Native Player, Account Entry, and Confirmable Comment Editor (A05)', () => {
  test('A05.1-PLAYER-CONTROLS: borrows exclusive #bilibili-player, passes native controls, multi-P, ?t=, and missing-host fallback', async ({ browser }) => {
    const { context, page, pageErrors } = await setupContext(browser, {
      htmlResolver: (url) => {
        if (url.pathname === '/video/BV9miss99999/') {
          return buildEnhancedVideoHtml({ missingPlayer: true });
        }
        if (url.pathname.startsWith('/video/')) {
          return buildEnhancedVideoHtml({ part: url.searchParams.get('p') || '1' });
        }
        return null;
      },
    });
    try {
      await page.goto('https://www.bilibili.com/video/BV1ab1234567/?p=1&t=23', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-thread-pin .im-video')).toBeVisible();
      await expect(page.locator('.im-thread-pin')).toContainText('P1 · 起播 23s');
      await expect(page.locator('.im-part-switcher .im-part-btn')).toHaveCount(2);

      // Verify part=1 & startTime=23 carried cleanly
      expect(await page.evaluate(() => window.__dingbiliNavigation().currentTarget)).toMatchObject({
        contentId: 'BV1ab1234567',
        part: '1',
        startTime: '23',
      });

      await page.evaluate(() => window.__fx.attachSyntheticMedia());

      // Borrow player -> verify same DOM identity and real progression
      await page.locator('.im-thread-pin .im-video').click();
      await expect.poll(() =>
        page.evaluate(() => window.__dingbiliNativeComponents().player.borrowed),
      ).toBe(true);
      await expect.poll(() =>
        page.evaluate(() => window.__fx.origVideo.currentTime > 0 && !window.__fx.origVideo.paused),
        { timeout: 5000 },
      ).toBe(true);

      // Native controls passthrough inside .im-video.is-playing
      await page.locator('#bilibili-player .bpx-player-ctrl-playbackrate').click();
      await page.locator('#bilibili-player .bpx-player-ctrl-full').click();
      expect(await page.evaluate(() => document.querySelector('#bilibili-player .bpx-player-container').getAttribute('data-screen'))).toBe('full');
      await page.locator('#bilibili-player .bpx-player-ctrl-full').click();
      expect(await page.evaluate(() => document.querySelector('#bilibili-player .bpx-player-container').getAttribute('data-screen'))).toBe('normal');

      await page.locator('#bilibili-player .bpx-player-dm-switch').click();
      await page.locator('#bilibili-player .bpx-player-ctrl-quality[data-quality="1080p"]').click();
      await page.locator('#bilibili-player .bpx-player-ctrl-quality[data-quality="4k-vip"]').click();
      await page.locator('#bilibili-player .bpx-player-ctrl-volume').click();
      await page.locator('#bilibili-player .bpx-player-ctrl-play').click();
      expect(await page.evaluate(() => window.__fx.origVideo.paused)).toBe(true);
      await page.locator('#bilibili-player .bpx-player-ctrl-play').click();

      const ctrlState = await page.evaluate(() => ({
        sameIdentity: document.getElementById('bilibili-player') === window.__fx.origPlayer,
        playbackRate: window.__fx.origVideo.playbackRate,
        muted: window.__fx.origVideo.muted,
        dmVisible: document.querySelector('#bilibili-player .bpx-danmaku-wrap').getAttribute('data-visible'),
        quality: document.querySelector('#bilibili-player .bpx-player-container').getAttribute('data-quality'),
        restricted: document.querySelector('#bilibili-player .bpx-player-container').getAttribute('data-quality-restricted'),
        playingVideoCount: window.__dingbiliNativeComponents().player.playingVideoCount,
        fullClicks: window.__fx.fullClicks,
        dmClicks: window.__fx.dmClicks,
        muteClicks: window.__fx.muteClicks,
      }));
      expect(ctrlState).toEqual({
        sameIdentity: true,
        playbackRate: 1.5,
        muted: false,
        dmVisible: '0',
        quality: '1080p',
        restricted: 'login-or-vip',
        playingVideoCount: 1,
        fullClicks: 2,
        dmClicks: 1,
        muteClicks: 1,
      });

      // Multi-P switcher navigates cleanly to ?p=2
      await page.locator('.im-part-switcher .im-part-btn[data-part="2"]').click();
      await page.waitForURL('https://www.bilibili.com/video/BV1ab1234567/?p=2');
      await expect(page.locator('.im-thread-pin')).toContainText('P1-05 样本视频 P2');

      // Missing player host shows native fallback without synthesizing duplicate video
      await page.goto('https://www.bilibili.com/video/BV9miss99999/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.im-thread-pin .im-video')).toBeVisible();
      await page.locator('.im-thread-pin .im-video').click();
      await expect(page.locator('.im-player-fallback-bar [data-act="player-native-fallback"]')).toBeVisible({ timeout: 5000 });
      expect(await page.evaluate(() => document.querySelectorAll('.im-video video').length)).toBe(0);
      await page.locator('.im-player-fallback-bar [data-act="player-native-fallback"]').click();
      await expect(page.locator('.im-chat-panel')).toHaveCount(0);

      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('A05.2-RESTORE-F1-F4-HOST-REPLACE-LATE: handles F1-F4 recovery, late-arriving hosts, and parent replacement for player + editor', async ({ browser }) => {
    // Part A: Delayed late host mount -> parent replacement -> F1/F2/F3/F4
    const delayed = await setupContext(browser, {
      htmlResolver: (url) => {
        if (url.pathname === '/video/BV1late12345/') {
          return buildEnhancedVideoHtml({ delayedHosts: true });
        }
        return null;
      },
    });
    try {
      await delayed.page.goto('https://www.bilibili.com/video/BV1late12345/', { waitUntil: 'domcontentloaded' });
      await expect(delayed.page.locator('.im-native-comment-dock[data-editor-waiting="1"]')).toBeVisible();

      // Inject native #bilibili-player & bili-comments late
      await delayed.page.evaluate(() => window.__fx.attachHostNodes());
      await expect(delayed.page.locator('.im-native-comment-slot bili-comments')).toHaveCount(1);
      await expect(delayed.page.locator('.im-native-comment-dock[data-editor-waiting="1"]')).toHaveCount(0);

      await delayed.page.evaluate(() => window.__fx.attachSyntheticMedia());
      await delayed.page.locator('.im-thread-pin .im-video').click();
      await expect.poll(() =>
        delayed.page.evaluate(() => !window.__fx.origVideo.paused),
        { timeout: 5000 },
      ).toBe(true);

      // Type draft inside editor then SPA navigate (F1) to /unsupported -> both player & editor restored cleanly
      await delayed.page.evaluate(() => {
        const host = window.__fx.origComments;
        const ta = host.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box').shadowRoot.querySelector('textarea');
        ta.value = 'F1草稿内容';
        history.pushState({ route: 'unsupported' }, '', '/unsupported');
      });
      await expect(delayed.page.locator('.im-chat-panel')).toHaveCount(0);

      const f1Restored = await delayed.page.evaluate(() => {
        const p = document.getElementById('bilibili-player');
        const c = document.querySelector('bili-comments');
        const ta = c.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box').shadowRoot.querySelector('textarea');
        return {
          samePlayer: p === window.__fx.origPlayer,
          playerParentId: p.parentElement.id,
          playerBeforeSib: p.nextElementSibling === document.getElementById('player-sibling'),
          playerPaused: window.__fx.origVideo.paused,
          sameEditor: c === window.__fx.origComments,
          editorParentId: c.parentElement.id,
          editorBeforeSib: c.nextElementSibling === document.getElementById('comment-sibling'),
          draftPreserved: ta.value,
        };
      });
      expect(f1Restored).toEqual({
        samePlayer: true,
        playerParentId: 'player-origin',
        playerBeforeSib: true,
        playerPaused: true,
        sameEditor: true,
        editorParentId: 'comment-origin',
        editorBeforeSib: true,
        draftPreserved: 'F1草稿内容',
      });

      // Return via SPA F1 back to video -> borrow again -> replace parent containers -> exit native must use new hosts cleanly
      await delayed.page.evaluate(() => history.pushState({ route: 'video' }, '', '/video/BV1late12345/'));
      await expect(delayed.page.locator('.im-native-comment-slot bili-comments')).toHaveCount(1);
      await delayed.page.locator('.im-thread-pin .im-video').click();
      await expect.poll(() => delayed.page.evaluate(() => window.__dingbiliNativeComponents().player.borrowed)).toBe(true);

      await delayed.page.evaluate(() => window.__fx.replaceParents());
      await expect.poll(() =>
        delayed.page.evaluate(() => window.__dingbiliNativeComponents().player.parentReplacedCount > 0),
      ).toBe(true);

      await delayed.page.locator('.im-native-comment-fallback').click();
      await expect(delayed.page.locator('.im-chat-panel')).toHaveCount(0);
      const afterReplace = await delayed.page.evaluate(() => ({
        oldOriginInDom: Boolean(document.getElementById('player-origin')),
        v2PlayerAlive: Boolean(document.querySelector('#player-origin-v2 #bilibili-player')),
        v2CommentsAlive: Boolean(document.querySelector('#comment-origin-v2 bili-comments')),
        playerCount: document.querySelectorAll('#bilibili-player').length,
        commentsCount: document.querySelectorAll('bili-comments').length,
      }));
      expect(afterReplace).toEqual({
        oldOriginInDom: false,
        v2PlayerAlive: true,
        v2CommentsAlive: true,
        playerCount: 1,
        commentsCount: 1,
      });

      // F2 Reload in native preserves usable single player + editor; re-enter IM & reload works
      await delayed.page.reload({ waitUntil: 'domcontentloaded' });
      await expect(delayed.page.locator('.im-chat-panel')).toHaveCount(0);
      await delayed.page.locator('.xim-fab').click();
      await expect(delayed.page.locator('.im-chat-panel')).toBeVisible();
      await delayed.page.reload({ waitUntil: 'domcontentloaded' });
      await expect(delayed.page.locator('.im-detail-view.is-open')).toBeVisible();

      // F3 Browser Back / Forward + persisted BFCache event sanity
      await delayed.page.goto('https://www.bilibili.com/unsupported', { waitUntil: 'domcontentloaded' });
      await delayed.page.goBack({ waitUntil: 'domcontentloaded' });
      await expect(delayed.page.locator('.im-detail-view.is-open')).toBeVisible();
      await delayed.page.goForward({ waitUntil: 'domcontentloaded' });
      await expect(delayed.page.locator('.im-chat-panel')).toHaveCount(0);
      await delayed.page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      await expect(delayed.page.locator('.im-chat-panel')).toHaveCount(0);

      expect(delayed.pageErrors).toEqual([]);
    } finally {
      await delayed.context.close();
    }

    // F4 Cold start fresh context
    const cold = await setupContext(browser);
    try {
      await cold.page.goto('https://www.bilibili.com/video/BV1ab1234567/', { waitUntil: 'domcontentloaded' });
      await expect(cold.page.locator('.im-native-comment-slot bili-comments')).toHaveCount(1);
      expect(await cold.page.evaluate(() => window.__dingbiliNativeComponents().player.playingVideoCount)).toBe(0);
      expect(cold.pageErrors).toEqual([]);
    } finally {
      await cold.context.close();
    }
  });

  test('A05.3-ACCOUNT-ENTRY-KF09: validates DingTalk titlebar + Feishu/WeCom avatars for anonymous login, fallback, signed-in, and late hydration', async ({ browser }) => {
    // 1. Anonymous with native login button across DingTalk + Feishu + WeCom
    const anonTrig = await setupContext(browser, {
      htmlResolver: (url) => (url.pathname.startsWith('/video/') ? buildEnhancedVideoHtml({ headerMode: 'anon-trigger' }) : null),
    });
    try {
      await anonTrig.page.goto('https://www.bilibili.com/video/BV1ab1234567/', { waitUntil: 'domcontentloaded' });
      await expect(anonTrig.page.locator('.im-titlebar .me-chip')).toBeVisible();
      await anonTrig.page.locator('.im-titlebar .me-chip').click();
      expect(await anonTrig.page.evaluate(() => window.__fx.loginClicks)).toBe(1);
      await expect(anonTrig.page.locator('#native-login-modal')).toBeVisible();

      // Switch to Feishu -> click rail avatar -> triggers native login
      await anonTrig.page.locator('.xim-skin-btn').first().click();
      await anonTrig.page.locator('.xim-skin-menu [data-skin="feishu"]').click();
      await anonTrig.page.locator('.im-rail-avatar').first().press('Enter');
      expect(await anonTrig.page.evaluate(() => window.__fx.loginClicks)).toBe(2);

      // Switch to WeCom -> click .im-rail-me -> triggers native login
      await anonTrig.page.locator('.xim-skin-btn').first().click();
      await anonTrig.page.locator('.xim-skin-menu [data-skin="wecom"]').click();
      await anonTrig.page.locator('.im-rail-me').click();
      expect(await anonTrig.page.evaluate(() => window.__fx.loginClicks)).toBe(3);

      expect(anonTrig.pageErrors).toEqual([]);
    } finally {
      await anonTrig.context.close();
    }

    // 2. Signed-in synthetic profile navigation & late hydration
    const signed = await setupContext(browser, {
      htmlResolver: (url) => {
        if (url.pathname === '/video/BV1hyd123456/') {
          return buildEnhancedVideoHtml({ headerMode: 'signed-in', delayedHeader: true });
        }
        return buildEnhancedVideoHtml({ headerMode: 'signed-in' });
      },
    });
    try {
      await signed.page.goto('https://www.bilibili.com/video/BV1hyd123456/', { waitUntil: 'domcontentloaded' });
      await expect(signed.page.locator('.im-titlebar .me-chip')).toHaveAttribute('title', /未登录/);
      await signed.page.evaluate(() => window.__fx.hydrateHeader());
      await expect.poll(() =>
        signed.page.evaluate(() => window.__dingbiliNativeComponents().account.displayName),
      ).toBe('晚到登录UP');
      await expect(signed.page.locator('.im-titlebar .me-chip')).toHaveAttribute('title', /晚到登录UP/);

      await signed.page.locator('.im-titlebar .me-chip').click();
      await signed.page.waitForURL('https://space.bilibili.com/424242');
      expect(signed.pageErrors).toEqual([]);
    } finally {
      await signed.context.close();
    }
  });

  test('A05.4-NATIVE-CANCEL-RELEASE-F1-F4: verifies dual-box, single-box, unconfirmable blocking, and F1-F4 mid-reply cleanup', async ({ browser }) => {
    for (const editorMode of ['dual-box', 'single-box']) {
      const { context, page, pageErrors } = await setupContext(browser, {
        htmlResolver: () => buildEnhancedVideoHtml({ editorMode }),
      });
      try {
        await page.goto('https://www.bilibili.com/video/BV1ab1234567/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-detail-view .im-msg[data-comment="true"]')).toHaveCount(1);

        // Enter top-level draft before triggering reply
        await page.evaluate((mode) => {
          const host = window.__fx.origComments;
          const topTa =
            mode === 'single-box'
              ? host.shadowRoot.querySelector('bili-comment-box').shadowRoot.querySelector('textarea')
              : host.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box').shadowRoot.querySelector('textarea');
          topTa.value = '保留草稿-' + mode;
        }, editorMode);

        // Reply A (root rpid=101 via hover .im-msg-tool) -> Open thread -> Reply B (sub rpid=102 via .im-inline-reply)
        const rootMsg = page.locator('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]').first();
        await rootMsg.hover();
        await rootMsg.locator('.im-msg-tool[data-action="native-reply"]').click();
        await expect(page.locator('.im-native-comment-caption span')).toHaveText('回复 作者甲');
        await expect(page.locator('.im-reply-preview')).toBeVisible();
        expect(await page.evaluate(() => window.__dingbiliNativeComponents().editor.nativeState.targetRpid)).toBe('101');

        await rootMsg.locator('.im-comment-replies-link').click();
        await expect(page.locator('.im-comment-thread-replies .im-msg')).toHaveCount(1);
        await page.locator('.im-comment-thread .im-msg').last().locator('.im-inline-reply[data-action="native-reply"]').click();
        await expect(page.locator('.im-native-comment-caption span')).toHaveText('回复 作者乙');
        expect(await page.evaluate(() => window.__dingbiliNativeComponents().editor.nativeState.targetRpid)).toBe('102');

        // Cancel twice -> native cancel delegates ONCE, markers/listeners cleared, draft kept, top-level publish hits top-level
        await page.locator('.im-cancel-reply').click();
        await expect(page.locator('.im-native-comment-caption span')).toHaveText('评论到当前视频');
        // Explicitly dispatch a second cancel click -> idempotent with 0 extra native delegations
        await page.evaluate(() => {
          document.querySelector('.im-cancel-reply')?.click();
        });
        const midCancel = await page.evaluate(() => window.__dingbiliNativeComponents().editor);
        expect(midCancel.cancelConfirmed).toBe(true);
        expect(midCancel.sendBlocked).toBe(false);
        expect(midCancel.nativeState.hasActiveTarget).toBe(false);
        expect(midCancel.targetListenerCount).toBe(0);
        expect(midCancel.cancelDelegationCount).toBe(1);

        const secondCancel = await page.evaluate(() => {
          const host = window.__fx.origComments;
          const attrLeft = [...host.shadowRoot.querySelectorAll('[data-bilishu-active-reply],[data-dingbili-active-reply]')].length;
          const topTa = host.shadowRoot.querySelector('bili-comment-box, bili-comments-header-renderer')?.shadowRoot?.querySelector('textarea')
            || host.shadowRoot.querySelector('bili-comments-header-renderer')?.shadowRoot?.querySelector('bili-comment-box')?.shadowRoot?.querySelector('textarea');
          return {
            hostReply: host.getAttribute('data-bilishu-reply') || host.getAttribute('data-dingbili-reply'),
            attrLeft,
            draft: topTa?.value || '',
            cancelClicks: window.__fx.cancelClicks,
          };
        });
        expect(secondCancel).toEqual({
          hostReply: null,
          attrLeft: 0,
          draft: '保留草稿-' + editorMode,
          cancelClicks: 1,
        });

        // Native top-level publish triggers once with targetRpid=''
        await page.evaluate((mode) => {
          const host = window.__fx.origComments;
          const box = mode === 'single-box'
            ? host.shadowRoot.querySelector('bili-comment-box')
            : host.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box');
          box.shadowRoot.querySelector('#pub button').click();
        }, editorMode);
        expect(await page.evaluate(() => window.__fx.publishedTargets)).toEqual([
          { mode: editorMode === 'single-box' ? 'single-box' : 'top-level', targetRpid: '', text: '保留草稿-' + editorMode },
        ]);

        // Re-enter reply A mid-session, then verify F1 SPA exit clears reply markers/listeners cleanly
        await rootMsg.hover();
        await rootMsg.locator('.im-msg-tool[data-action="native-reply"]').click();
        await expect(page.locator('.im-native-comment-caption span')).toHaveText('回复 作者甲');
        await page.evaluate(() => history.pushState({}, '', '/unsupported'));
        await expect(page.locator('.im-chat-panel')).toHaveCount(0);
        expect(await page.evaluate(() => {
          const host = window.__fx.origComments;
          return {
            hostReply: host.getAttribute('data-bilishu-reply') || host.getAttribute('data-dingbili-reply'),
            activeAttrCount: host.shadowRoot.querySelectorAll('[data-bilishu-active-reply],[data-dingbili-active-reply]').length,
          };
        })).toEqual({ hostReply: null, activeAttrCount: 0 });

        // F2 Reload + F3 Back/Forward mid-reply cleanup
        await page.goto('https://www.bilibili.com/video/BV1ab1234567/', { waitUntil: 'domcontentloaded' });
        const f2Root = page.locator('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]').first();
        await f2Root.hover();
        await f2Root.locator('.im-msg-tool[data-action="native-reply"]').click();
        await expect(page.locator('.im-native-comment-caption span')).toHaveText('回复 作者甲');
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-native-comment-caption span')).toHaveText('评论到当前视频');
        await page.goto('https://www.bilibili.com/unsupported', { waitUntil: 'domcontentloaded' });
        await page.goBack({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('.im-detail-view.is-open')).toBeVisible();
        await expect(page.locator('.im-native-comment-caption span')).toHaveText('评论到当前视频');

        expect(pageErrors).toEqual([]);
      } finally {
        await context.close();
      }
    }

    // F4 Cold start fresh context + Sticky unconfirmable host blocks skin publish and forces native fallback
    const sticky = await setupContext(browser, {
      htmlResolver: () => buildEnhancedVideoHtml({ editorMode: 'unconfirmable-sticky' }),
    });
    try {
      await sticky.page.goto('https://www.bilibili.com/video/BV1ab1234567/', { waitUntil: 'domcontentloaded' });
      const sRoot = sticky.page.locator('.im-detail-view .im-detail-body > .im-msg[data-comment="true"]').first();
      await sRoot.hover();
      await sRoot.locator('.im-msg-tool[data-action="native-reply"]').click();
      await sticky.page.locator('.im-cancel-reply').click();
      await expect(sticky.page.locator('.im-native-comment-warning [data-act="comment-cancel-fallback"]')).toBeVisible({ timeout: 3000 });
      await sticky.page.evaluate(() => {
        window.__fx.origComments.shadowRoot.querySelector('bili-comments-header-renderer').shadowRoot.querySelector('bili-comment-box').shadowRoot.querySelector('#pub button').click();
      });
      expect(await sticky.page.evaluate(() => window.__fx.publishedTargets.length)).toBe(0);
      await sticky.page.locator('.im-native-comment-warning [data-act="comment-cancel-fallback"]').click();
      await expect(sticky.page.locator('.im-chat-panel')).toHaveCount(0);
      expect(sticky.pageErrors).toEqual([]);
    } finally {
      await sticky.context.close();
    }
  });
});

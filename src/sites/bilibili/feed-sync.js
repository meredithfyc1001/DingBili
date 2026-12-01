export const SHELL_IGNORE_SELECTOR =
  '.im-chat-panel,.im-list-panel,.im-rail,.im-strip,.im-titlebar,.xim-skin-menu,.im-search-view,.im-create-menu,.im-img-modal,.im-video-modal,.im-colleague-view';

const HEADER_SELECTOR =
  '#biliMainHeader, .bili-header, .header-avatar-wrap, .header-entry-mini, .header-login-entry, .go-login-btn, .login-btn';
const DETAIL_SELECTOR =
  '#viewbox_report, h1.video-title, .up-info-container, .video-toolbar-left, #bilibili-player, #player-origin, #comment-origin, bili-comments, .video-pod__list, #multi_page';

/**
 * Stable signature of rendered feed fields used to detect renames, late metadata, and URL param updates.
 */
export function computeFeedFieldSig(t) {
  if (!t) return '';
  return JSON.stringify([
    t.id || '',
    t.href || t.targetUrl || '',
    t.text || '',
    t.name || '',
    t.handle || '',
    t.profileHref || '',
    t.time || '',
    t.video?.poster || '',
    t.viewCount || '',
    t.likeCount || '',
    t.rtCount || '',
    Boolean(t.liked),
    Boolean(t.retweeted),
    t.nativeContent ? '1' : '0',
    t.sourceLabel || '',
  ]);
}

/**
 * Incremental DOM feed sync engine eliminating full-document scans on unrelated host mutations.
 */
export function createFeedSyncEngine({
  cardSelector,
  extractCard,
  getSeasonNodes = () => [],
  getCurrentVideoNode = () => null,
  seasonSelector = 'a[href*="/bangumi/"]',
} = {}) {
  const recordsById = new Map();
  const elToId = new WeakMap();
  const dirtyAdded = new Set();
  const dirtyMutated = new Set();
  const dirtyRemoved = new Set();
  let dirtySeason = false;
  let initialized = false;
  let batchRefresh = { active: false, startedAt: 0, timedOut: false };

  const metrics = {
    fullScanCount: 0,
    incrementalScanCount: 0,
    extractedCardCount: 0,
    addedCardCount: 0,
    updatedCardCount: 0,
    removedCardCount: 0,
    recycledCardCount: 0,
    ignoredMutationCount: 0,
  };

  function isIgnoredNode(node) {
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    return Boolean(el?.closest?.(SHELL_IGNORE_SELECTOR));
  }

  function clearDirty() {
    dirtyAdded.clear();
    dirtyMutated.clear();
    dirtyRemoved.clear();
    dirtySeason = false;
  }

  function reset({ keepBatch = false } = {}) {
    recordsById.clear();
    clearDirty();
    initialized = false;
    if (!keepBatch) {
      batchRefresh = { active: false, startedAt: 0, timedOut: false };
    }
  }

  function startBatchRefresh(now = Date.now()) {
    reset({ keepBatch: true });
    batchRefresh = { active: true, startedAt: now, timedOut: false };
  }

  function finishBatchRefresh({ timedOut = false } = {}) {
    batchRefresh = {
      active: false,
      startedAt: batchRefresh.startedAt,
      timedOut: Boolean(timedOut),
    };
  }

  function bindCardRecord(el, data, status = 'live') {
    const prev = recordsById.get(data.id);
    if (prev?.el && prev.el !== el) {
      elToId.delete(prev.el);
    }
    const rec = {
      id: data.id,
      el,
      data,
      fieldSig: computeFeedFieldSig(data),
      status,
    };
    recordsById.set(data.id, rec);
    if (el) elToId.set(el, data.id);
    return rec;
  }

  function classifyMutations(records, { routeKind = 'explore' } = {}) {
    let hasFeedDirty = false;
    let hasHeaderDirty = false;
    let hasDetailDirty = false;
    let hasSearchDirty = false;
    let ignoredInBatch = 0;

    for (const rec of records || []) {
      const targetEl = rec.target?.nodeType === 1 ? rec.target : rec.target?.parentElement;
      if (!targetEl || isIgnoredNode(targetEl)) {
        ignoredInBatch += 1;
        continue;
      }

      if (targetEl.closest(HEADER_SELECTOR)) {
        hasHeaderDirty = true;
      }
      if (targetEl.closest(DETAIL_SELECTOR)) {
        hasDetailDirty = true;
      }

      if (rec.type === 'childList') {
        const parentCard = cardSelector ? targetEl.closest?.(cardSelector) : null;
        if (parentCard) {
          dirtyMutated.add(parentCard);
          hasFeedDirty = true;
        }

        for (const n of rec.addedNodes || []) {
          if (n.nodeType !== 1 || isIgnoredNode(n)) continue;
          if (cardSelector && n.matches?.(cardSelector)) {
            dirtyAdded.add(n);
            hasFeedDirty = true;
            if (routeKind === 'search') hasSearchDirty = true;
          } else if (cardSelector && n.closest?.(cardSelector)) {
            dirtyMutated.add(n.closest(cardSelector));
            hasFeedDirty = true;
          } else if (n.childElementCount > 0 && cardSelector) {
            const nested = n.querySelectorAll(cardSelector);
            if (nested.length > 0) {
              for (const c of nested) dirtyAdded.add(c);
              hasFeedDirty = true;
              if (routeKind === 'search') hasSearchDirty = true;
            }
          }

          if (
            n.matches?.(DETAIL_SELECTOR) ||
            (n.childElementCount > 0 && n.querySelector?.(DETAIL_SELECTOR))
          ) {
            hasDetailDirty = true;
          }
          if (
            n.matches?.(HEADER_SELECTOR) ||
            (n.childElementCount > 0 && n.querySelector?.(HEADER_SELECTOR))
          ) {
            hasHeaderDirty = true;
          }
          if (routeKind === 'channel' && seasonSelector) {
            if (
              n.matches?.(seasonSelector) ||
              (n.childElementCount > 0 && n.querySelector?.(seasonSelector))
            ) {
              dirtySeason = true;
              hasFeedDirty = true;
            }
          }
        }

        for (const n of rec.removedNodes || []) {
          if (n.nodeType !== 1) continue;
          if (elToId.has(n)) {
            dirtyRemoved.add(n);
            hasFeedDirty = true;
          } else if (parentCard) {
            dirtyMutated.add(parentCard);
            hasFeedDirty = true;
          } else if (n.childElementCount > 0 || recordsById.size > 0) {
            for (const tracked of recordsById.values()) {
              if (tracked.el && tracked.el.isConnected === false && !dirtyRemoved.has(tracked.el)) {
                dirtyRemoved.add(tracked.el);
                hasFeedDirty = true;
              }
            }
          }
          if (routeKind === 'search' && cardSelector && (n.matches?.(cardSelector) || n.childElementCount > 0)) {
            hasSearchDirty = true;
          }
        }
      } else if (rec.type === 'characterData' || rec.type === 'attributes') {
        const card = cardSelector ? targetEl.closest?.(cardSelector) : null;
        if (card) {
          dirtyMutated.add(card);
          hasFeedDirty = true;
          if (routeKind === 'search') hasSearchDirty = true;
        }
      }
    }

    if (!hasFeedDirty && !hasHeaderDirty && !hasDetailDirty && !hasSearchDirty && ignoredInBatch > 0) {
      metrics.ignoredMutationCount += ignoredInBatch;
    }

    return { hasFeedDirty, hasHeaderDirty, hasDetailDirty, hasSearchDirty };
  }

  function extractOne(el) {
    metrics.extractedCardCount += 1;
    return extractCard(el);
  }

  function upsertCardElement(el, added, updated, processedIds) {
    const t = extractOne(el);
    if (!t || !t.id) return;
    if (processedIds.has(t.id)) return;

    const existing = recordsById.get(t.id);
    if (!existing) {
      processedIds.add(t.id);
      bindCardRecord(el, t, 'live');
      added.push(t);
      metrics.addedCardCount += 1;
      return;
    }

    // Deduplicate: ignore another disconnected/duplicate card if existing card is live on another connected element
    if (existing.el && existing.el !== el && existing.el.isConnected && existing.status === 'live') {
      return;
    }

    processedIds.add(t.id);
    const nextSig = computeFeedFieldSig(t);
    const prevItem = existing.data;
    const prevStatus = existing.status;
    const changed = nextSig !== existing.fieldSig || prevStatus !== 'live';
    bindCardRecord(el, t, 'live');
    if (changed) {
      updated.push({ item: t, prevItem, reborn: prevStatus !== 'live' });
      metrics.updatedCardCount += 1;
    }
  }

  function runFullScan(doc, { routeKind = 'explore', includeCurrentVideo = true } = {}) {
    metrics.fullScanCount += 1;
    clearDirty();
    initialized = true;

    const added = [];
    const updated = [];
    const removed = [];
    const seenThisScan = new Set();

    const cards = cardSelector
      ? [...(doc?.querySelectorAll?.(cardSelector) || [])].filter((el) => !isIgnoredNode(el))
      : [];
    const seasonNodes = routeKind === 'channel' ? getSeasonNodes() || [] : [];
    const currentNode = includeCurrentVideo ? getCurrentVideoNode() : null;
    const allNodes = [...(currentNode ? [currentNode] : []), ...cards, ...seasonNodes];

    for (const el of allNodes) {
      upsertCardElement(el, added, updated, seenThisScan);
    }

    for (const [id, rec] of [...recordsById.entries()]) {
      if (!seenThisScan.has(id) && (!rec.el || !rec.el.isConnected)) {
        recordsById.delete(id);
        removed.push(id);
        metrics.removedCardCount += 1;
      }
    }

    if (batchRefresh.active && seenThisScan.size > 0) {
      finishBatchRefresh({ timedOut: false });
    }

    return {
      added,
      updated,
      removed,
      recycled: [],
      seasonDirty: false,
      liveCount: liveRecordCount(),
      batchCompleted: batchRefresh.active === false && seenThisScan.size > 0,
    };
  }

  function flushIncremental({ routeKind = 'explore', virtualScrollActive = false } = {}) {
    metrics.incrementalScanCount += 1;
    const added = [];
    const updated = [];
    const removed = [];
    const recycled = [];
    const processedIds = new Set();

    const addedCandidates = [...dirtyAdded];
    const mutatedCandidates = [...dirtyMutated];
    const removedCandidates = [...dirtyRemoved];
    const hadSeasonDirty = dirtySeason;
    clearDirty();

    const addedSet = new Set(addedCandidates);
    for (const el of mutatedCandidates) {
      if (!el?.isConnected || isIgnoredNode(el)) continue;
      const oldId = elToId.get(el);
      const t = extractOne(el);
      if (!t || !t.id) continue;
      if (processedIds.has(t.id)) continue;

      if (oldId && oldId !== t.id) {
        const oldRec = recordsById.get(oldId);
        if (oldRec?.el === el) {
          recordsById.delete(oldId);
          removed.push(oldId);
          metrics.removedCardCount += 1;
        }
      }

      const existing = recordsById.get(t.id);
      if (!existing) {
        processedIds.add(t.id);
        bindCardRecord(el, t, 'live');
        added.push(t);
        metrics.addedCardCount += 1;
      } else if (existing.el === el || !existing.el?.isConnected || existing.status !== 'live') {
        processedIds.add(t.id);
        const nextSig = computeFeedFieldSig(t);
        const prevItem = existing.data;
        const prevStatus = existing.status;
        bindCardRecord(el, t, 'live');
        if (nextSig !== existing.fieldSig || prevStatus !== 'live') {
          updated.push({ item: t, prevItem, reborn: prevStatus !== 'live' });
          metrics.updatedCardCount += 1;
        }
      }
      addedSet.delete(el);
    }

    for (const el of addedCandidates) {
      if (!addedSet.has(el) || !el?.isConnected || isIgnoredNode(el)) continue;
      upsertCardElement(el, added, updated, processedIds);
    }

    if (routeKind === 'channel' && hadSeasonDirty) {
      for (const el of getSeasonNodes() || []) {
        if (!el?.isConnected || isIgnoredNode(el)) continue;
        upsertCardElement(el, added, updated, processedIds);
      }
    }

    const removalTargets = [];
    for (const removedEl of removedCandidates) {
      const id = elToId.get(removedEl);
      if (!id) continue;
      const rec = recordsById.get(id);
      if (!rec || rec.el !== removedEl || rec.el.isConnected) continue;
      removalTargets.push({ id, rec });
    }
    // Also reconcile any previously bound record whose element detached cleanly without being replaced
    for (const [id, rec] of recordsById.entries()) {
      if (rec.status === 'live' && rec.el && !rec.el.isConnected && !removalTargets.some((x) => x.id === id)) {
        removalTargets.push({ id, rec });
      }
    }

    const candidateDeleteIds = new Set(removalTargets.map((x) => x.id));
    const remainingConnectedCount = [...recordsById.values()].filter(
      (rec) => !candidateDeleteIds.has(rec.id) && rec.status === 'live' && rec.el?.isConnected,
    ).length;

    for (const { id, rec } of removalTargets) {
      if (remainingConnectedCount > 0 && virtualScrollActive && !batchRefresh.active) {
        if (rec.status !== 'recycled') {
          rec.status = 'recycled';
          recycled.push(id);
          metrics.recycledCardCount += 1;
        }
      } else {
        elToId.delete(rec.el);
        recordsById.delete(id);
        removed.push(id);
        metrics.removedCardCount += 1;
      }
    }

    let batchCompleted = false;
    if (batchRefresh.active && (added.length > 0 || updated.length > 0)) {
      finishBatchRefresh({ timedOut: false });
      batchCompleted = true;
    }

    return {
      added,
      updated,
      removed,
      recycled,
      seasonDirty: hadSeasonDirty,
      liveCount: liveRecordCount(),
      batchCompleted,
    };
  }

  function liveRecordCount() {
    let count = 0;
    for (const rec of recordsById.values()) {
      if (rec.status === 'live') count += 1;
    }
    return count;
  }

  function getMetrics() {
    let recycledCount = 0;
    for (const rec of recordsById.values()) {
      if (rec.status === 'recycled') recycledCount += 1;
    }
    return Object.freeze({
      ...metrics,
      trackedCount: recordsById.size,
      liveCount: liveRecordCount(),
      recycledCount,
      initialized,
      batchActive: batchRefresh.active,
      batchTimedOut: batchRefresh.timedOut,
    });
  }

  return {
    classifyMutations,
    runFullScan,
    flushIncremental,
    reset,
    startBatchRefresh,
    finishBatchRefresh,
    hasId: (id) => recordsById.has(id),
    getRecord: (id) => recordsById.get(id) || null,
    getAllItems: () => [...recordsById.values()].map((r) => r.data),
    isInitialized: () => initialized,
    isBatchActive: () => batchRefresh.active,
    getBatchState: () => ({ ...batchRefresh }),
    getMetrics,
  };
}

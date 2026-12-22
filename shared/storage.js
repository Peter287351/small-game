/**
 * LocalStorage helper for persisting best integrity %, rank, and clear counts
 * across both games and all 4 difficulty tiers (+ no-hit crown).
 */
(function (global) {
  'use strict';

  const KEY = 'zangeki_duo_records_v1';

  function loadAll() {
    try {
      const raw = global.localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveAll(data) {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(data));
    } catch (_) {
      // Ignore storage quota or private mode failures
    }
  }

  function getRecord(gameId, diffId) {
    const all = loadAll();
    return (all[gameId] && all[gameId][diffId]) || null;
  }

  function saveResult(gameId, diffId, result) {
    const all = loadAll();
    if (!all[gameId]) all[gameId] = {};
    const prev = all[gameId][diffId];
    const next = {
      bestPct: prev ? Math.max(prev.bestPct, result.pct) : result.pct,
      cleared: (prev && prev.cleared) || result.cleared,
      noHit: (prev && prev.noHit) || (result.cleared && result.noHit),
      bestRank: pickBetterRank(prev ? prev.bestRank : null, result.rank),
      plays: (prev ? prev.plays : 0) + 1,
      clears: (prev ? prev.clears : 0) + (result.cleared ? 1 : 0),
      updatedAt: Date.now()
    };
    if (result.cleared) {
      next.bestClearPct = prev && prev.bestClearPct != null
        ? Math.max(prev.bestClearPct, result.pct)
        : result.pct;
    } else if (prev && prev.bestClearPct != null) {
      next.bestClearPct = prev.bestClearPct;
    }
    all[gameId][diffId] = next;
    saveAll(all);
    return next;
  }

  const RANK_ORDER = { F: 0, C: 1, B: 2, A: 3, S: 4, SS: 5, SSS: 6 };

  function pickBetterRank(a, b) {
    if (!a) return b;
    if (!b) return a;
    return (RANK_ORDER[b] || 0) >= (RANK_ORDER[a] || 0) ? b : a;
  }

  function getGameSummary(gameId) {
    const all = loadAll();
    return all[gameId] || {};
  }

  global.DuoStorage = {
    getRecord,
    saveResult,
    getGameSummary
  };
})(window);

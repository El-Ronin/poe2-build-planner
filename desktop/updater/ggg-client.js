"use strict";

const { URL } = require("url");

const ALLOWED_POE_HOSTS = new Set([
  "www.pathofexile.com",
  "pathofexile.com",
  "es.pathofexile.com",
  "www.pathofexile2.com",
  "pathofexile2.com",
  "web.poecdn.com",
]);

const ALLOWED_GITHUB_HOSTS = new Set([
  "github.com",
  "api.github.com",
  "raw.githubusercontent.com",
]);

const ALLOWED_GITHUB_PATH_PREFIXES = [
  "/grindinggear/poe2-skilltree-export",
  "/repos/grindinggear/poe2-skilltree-export",
];

function assertAllowedGggUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch (err) {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }
  if (parsed.protocol !== "https:") {
    throw new Error(`Blocked non-HTTPS URL: ${rawUrl}`);
  }
  const host = parsed.hostname.toLowerCase();
  if (ALLOWED_POE_HOSTS.has(host)) {
    return parsed.toString();
  }
  if (ALLOWED_GITHUB_HOSTS.has(host)) {
    const okPath = ALLOWED_GITHUB_PATH_PREFIXES.some((prefix) =>
      parsed.pathname.toLowerCase().startsWith(prefix)
    );
    if (okPath) return parsed.toString();
  }
  throw new Error(`Blocked non-official host/path: ${rawUrl}`);
}

async function fetchOfficial(rawUrl, options = {}) {
  const safeUrl = assertAllowedGggUrl(rawUrl);
  const timeoutMs = options.timeoutMs || 12000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(safeUrl, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: Object.assign(
        {
          "User-Agent": "PoE2DesktopBuildPlanner/2.0 (Official-Data-Sync)",
          Accept: options.accept || "application/json,text/html;q=0.9,*/*;q=0.8",
        },
        options.headers || {}
      ),
    });
    // Re-verify final redirected URL stays on official GGG hosts
    if (res.url) {
      assertAllowedGggUrl(res.url);
    }
    const text = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        url: safeUrl,
        error: `HTTP ${res.status} (${res.statusText || "Error"})`,
        body: text,
      };
    }
    return { ok: true, status: res.status, url: safeUrl, body: text };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      url: safeUrl,
      error: err && err.message ? err.message : String(err),
      body: "",
    };
  } finally {
    clearTimeout(timer);
  }
}

const GGG_ENDPOINTS = {
  treeCommits: "https://api.github.com/repos/grindinggear/poe2-skilltree-export/commits?per_page=1",
  treeDataRaw: "https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/main/data.json",
  tradeItemsEn: "https://www.pathofexile.com/api/trade2/data/items",
  tradeItemsEs: "https://es.pathofexile.com/api/trade2/data/items",
  tradeStatsEn: "https://www.pathofexile.com/api/trade2/data/stats",
  tradeStatsEs: "https://es.pathofexile.com/api/trade2/data/stats",
  forumPatchNotesEn: "https://www.pathofexile.com/forum/view-forum/patch-notes",
  forumPatchNotesEs: "https://es.pathofexile.com/forum/view-forum/patch-notes",
  forumEarlyAccessEn: "https://www.pathofexile.com/forum/view-forum/path-of-exile-2-early-access",
};

module.exports = {
  ALLOWED_POE_HOSTS,
  ALLOWED_GITHUB_HOSTS,
  GGG_ENDPOINTS,
  assertAllowedGggUrl,
  fetchOfficial,
};

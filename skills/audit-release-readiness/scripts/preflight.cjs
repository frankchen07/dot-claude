#!/usr/bin/env node
// Mechanical pre-launch checks for audit-release-readiness. No dependencies.
// Each check returns { id, status, detail } with status pass | fail | missing | needs-evidence.

const DEFAULT_TIMEOUT_MS = 10000;

// Returns get(url): one GET with a timeout covering headers and body.
function makeGet(timeoutMs) {
  return async (url) => {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(timeoutMs) });
    return { status: res.status, headers: res.headers, body: await res.text() };
  };
}

// Turns a thrown fetch/DNS error into readable text: timeouts, TLS and DNS codes live in e.cause.
function describe(e) {
  if (e.name === "TimeoutError" || e.name === "AbortError") return "timed out";
  const cause = e.cause && (e.cause.code || e.cause.message);
  return cause ? `${e.message} (${cause})` : e.message;
}

// Runs one check; a thrown error becomes a fail for that check instead of killing the run.
async function safe(id, fn) {
  try {
    return await fn();
  } catch (e) {
    return result(id, "fail", `check failed: ${describe(e)}`);
  }
}

function looksLikeHtml(res) {
  return /text\/html/i.test(res.headers.get("content-type") || "") || /^\s*<(!doctype|html)/i.test(res.body);
}

function result(id, status, detail) {
  return { id, status, detail };
}

async function checkRobots(get, base) {
  const res = await get(new URL("/robots.txt", base));
  if (res.status !== 200) return { r: result("robots", "missing", `/robots.txt returned ${res.status}`), body: "" };
  if (looksLikeHtml(res)) return { r: result("robots", "missing", "/robots.txt serves an HTML page (app fallback route)"), body: "" };
  // A group is consecutive User-agent lines followed by rules; a rule line ends the agent list.
  let agents = [];
  let inRules = false;
  for (const raw of res.body.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const [key, ...rest] = line.split(":");
    const value = rest.join(":").trim();
    if (/^user-agent$/i.test(key)) {
      if (inRules) { agents = []; inRules = false; }
      agents.push(value);
    } else if (/^(allow|disallow)$/i.test(key)) {
      inRules = true;
    }
    if (/^disallow$/i.test(key) && agents.includes("*") && (value === "/" || value === "/*")) {
      return { r: result("robots", "fail", "robots.txt disallows / for all crawlers (staging leftover?)"), body: res.body };
    }
  }
  return { r: result("robots", "pass", "robots.txt present and does not block the site"), body: res.body };
}

const SITEMAP_SAMPLE = 10;

async function checkSitemap(get, base, robotsBody) {
  const listed = /^\s*sitemap:\s*(\S+)/im.exec(robotsBody);
  const sitemapUrl = listed ? new URL(listed[1], base) : new URL("/sitemap.xml", base);
  const res = await get(sitemapUrl);
  if (res.status !== 200 || !/<(urlset|sitemapindex)[\s>]/i.test(res.body)) {
    return result("sitemap", "missing", `${sitemapUrl} returned ${res.status} or is not a sitemap`);
  }
  const locs = [...res.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);
  if (locs.length === 0) return result("sitemap", "fail", `${sitemapUrl} lists no URLs`);
  if (/<sitemapindex[\s>]/i.test(res.body)) {
    return result("sitemap", "pass", `${sitemapUrl} is a sitemap index of ${locs.length} sitemaps (child URLs not sampled)`);
  }
  // Only fetch URLs on the audited host; preflight never probes sites that aren't frank's.
  const sameHost = locs.filter((loc) => { try { return new URL(loc).host === base.host; } catch { return false; } });
  const offHost = locs.length - sameHost.length;
  const offNote = offHost ? `; ${offHost} on another host, not fetched` : "";
  const sample = sameHost.slice(0, SITEMAP_SAMPLE);
  const dead = [];
  for (const loc of sample) {
    const r = await get(loc).catch((e) => ({ status: describe(e) }));
    if (r.status !== 200) dead.push(`${loc} (${r.status})`);
  }
  if (dead.length) return result("sitemap", "fail", `dead URLs in sitemap: ${dead.join(", ")}${offNote}`);
  return result("sitemap", "pass", `${sitemapUrl} lists ${locs.length} URLs; first ${sample.length} return 200${offNote}`);
}

// Attributes of every <tag ...> in html, as plain objects with lowercased keys.
function tags(html, name) {
  const out = [];
  for (const m of html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, "gi"))) {
    const attrs = {};
    for (const a of m[1].matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      attrs[a[1].toLowerCase()] = a[3] ?? a[4] ?? a[5];
    }
    out.push(attrs);
  }
  return out;
}

function checkNoindex(home) {
  const header = home.headers.get("x-robots-tag") || "";
  const meta = tags(home.body, "meta").filter((t) => /^(robots|googlebot)$/i.test(t.name || "")).map((t) => t.content || "");
  const hit = [header, ...meta].find((v) => /noindex|none/i.test(v));
  if (hit !== undefined) return result("noindex", "fail", `homepage is noindex ("${hit}"); fine on preview, a blocker on prod`);
  return result("noindex", "pass", "homepage is indexable");
}

const OG_REQUIRED = ["og:title", "og:description", "og:image"];

function checkOgTags(html) {
  const present = new Set(tags(html, "meta").map((t) => t.property || t.name).filter(Boolean));
  const missing = OG_REQUIRED.filter((p) => !present.has(p));
  if (missing.length) return result("og-tags", "fail", `homepage missing ${missing.join(", ")}`);
  return result("og-tags", "pass", `homepage has ${OG_REQUIRED.join(", ")}`);
}

function checkJsonLd(html) {
  const blocks = [...html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  if (blocks.length === 0) return result("json-ld", "missing", "homepage has no JSON-LD structured data");
  const types = [];
  for (const [i, block] of blocks.entries()) {
    try {
      const data = JSON.parse(block);
      for (const node of [].concat(data["@graph"] || data)) if (node && node["@type"]) types.push(node["@type"]);
    } catch (e) {
      return result("json-ld", "fail", `JSON-LD block ${i + 1} does not parse: ${e.message}`);
    }
  }
  return result("json-ld", "pass", `${blocks.length} JSON-LD block(s) parse; types: ${types.join(", ") || "none"}`);
}

async function checkFavicon(get, base, html) {
  const declared = tags(html, "link").find((t) => /(^|\s)icon(\s|$)/i.test(t.rel || "") && t.href);
  const iconUrl = new URL(declared ? declared.href : "/favicon.ico", base);
  const res = await get(iconUrl);
  if (res.status === 200 && !looksLikeHtml(res)) return result("favicon", "pass", `${iconUrl} returns 200`);
  const why = res.status === 200 ? "returned an HTML page (app fallback route)" : `returned ${res.status}`;
  return result("favicon", declared ? "fail" : "missing", `${iconUrl} ${why}`);
}

function checkSecurityHeaders(headers) {
  const csp = headers.get("content-security-policy") || "";
  const missing = [];
  if (!headers.get("strict-transport-security")) missing.push("strict-transport-security");
  if (!csp) missing.push("content-security-policy");
  if (!/nosniff/i.test(headers.get("x-content-type-options") || "")) missing.push("x-content-type-options: nosniff");
  if (!headers.get("x-frame-options") && !/frame-ancestors/i.test(csp)) missing.push("x-frame-options or CSP frame-ancestors");
  if (missing.length) return result("security-headers", "fail", `homepage missing ${missing.join(", ")}`);
  return result("security-headers", "pass", "HSTS, CSP, nosniff and frame protection present (values not judged; audit-security owns that)");
}

async function checkHttpsRedirect(httpUrl, timeoutMs) {
  const res = await fetch(httpUrl, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
  const location = res.headers.get("location") || "";
  if (res.status >= 300 && res.status < 400 && location.startsWith("https://")) {
    return result("https-redirect", "pass", `${httpUrl} redirects (${res.status}) to ${location}`);
  }
  return result("https-redirect", "fail", `${httpUrl} returned ${res.status}${location ? ` -> ${location}` : ""}, expected redirect to https`);
}

async function checkNotFound(get, base) {
  const probe = new URL(`/__preflight-${Date.now().toString(36)}`, base);
  const res = await get(probe);
  if (res.status === 404 || res.status === 410) return result("not-found", "pass", `unknown path returns ${res.status}`);
  return result("not-found", "fail", `unknown path returns ${res.status}, expected 404 (soft 404 hurts SEO and hides broken links)`);
}

async function txt(resolveTxt, name) {
  try {
    return (await resolveTxt(name)).map((chunks) => chunks.join(""));
  } catch (e) {
    if (e.code === "ENOTFOUND" || e.code === "ENODATA") return [];
    throw e;
  }
}

// opts.resolveTxt defaults to dns.promises.resolveTxt; opts.dkimSelector is e.g. "google" or "s1".
async function checkEmailDns(domain, opts = {}) {
  const resolveTxt = opts.resolveTxt || require("node:dns").promises.resolveTxt;
  const results = [];

  results.push(await safe("spf", async () => {
    const spf = (await txt(resolveTxt, domain)).filter((r) => /^v=spf1(\s|$)/i.test(r));
    if (spf.length === 0) return result("spf", "missing", `no SPF record on ${domain}`);
    if (spf.length > 1) return result("spf", "fail", `${spf.length} SPF records on ${domain} (must be exactly one): ${spf.join(" | ")}`);
    return result("spf", "pass", spf[0]);
  }));

  results.push(await safe("dmarc", async () => {
    const dmarc = (await txt(resolveTxt, `_dmarc.${domain}`)).filter((r) => /^v=DMARC1/i.test(r));
    if (dmarc.length === 0) return result("dmarc", "missing", `no DMARC record at _dmarc.${domain}`);
    if (dmarc.length > 1) return result("dmarc", "fail", `${dmarc.length} DMARC records at _dmarc.${domain}; with more than one, no policy applies`);
    const policy = (/;\s*p\s*=\s*(\w+)/i.exec(dmarc[0]) || [])[1] || "unset";
    return result("dmarc", "pass", `p=${policy}${policy === "none" ? " (monitoring only, nothing is rejected)" : ""}: ${dmarc[0]}`);
  }));

  if (!opts.dkimSelector) {
    results.push(result("dkim", "needs-evidence", "DKIM needs the sender's selector (e.g. google, s1, resend); rerun with --dkim-selector"));
  } else {
    const name = `${opts.dkimSelector}._domainkey.${domain}`;
    results.push(await safe("dkim", async () => {
      const dkim = (await txt(resolveTxt, name)).filter((r) => /(^|;)\s*p=[^;\s]+/.test(r));
      return dkim.length ? result("dkim", "pass", `key published at ${name}`) : result("dkim", "missing", `no DKIM key at ${name} (or key revoked: empty p=)`);
    }));
  }
  return results;
}

// opts.httpUrl overrides where the http->https redirect is probed (tests point it at a local server).
// opts.timeoutMs caps each request (default 10s).
async function checkSite(url, opts = {}) {
  const base = new URL(url);
  const timeoutMs = opts.timeoutMs || DEFAULT_TIMEOUT_MS;
  const get = makeGet(timeoutMs);
  const httpUrl = opts.httpUrl || Object.assign(new URL(base), { protocol: "http:" }).href;
  const results = [];
  results.push(await safe("https-redirect", () => checkHttpsRedirect(httpUrl, timeoutMs)));
  let robotsBody = "";
  results.push(await safe("robots", async () => {
    const robots = await checkRobots(get, base);
    robotsBody = robots.body;
    return robots.r;
  }));
  results.push(await safe("sitemap", () => checkSitemap(get, base, robotsBody)));
  results.push(await safe("not-found", () => checkNotFound(get, base)));
  let home;
  try {
    home = await get(base);
  } catch (e) {
    for (const id of ["noindex", "security-headers", "og-tags", "json-ld", "favicon"]) {
      results.push(result(id, "fail", `homepage request failed: ${describe(e)}`));
    }
    return results;
  }
  results.push(checkNoindex(home));
  results.push(checkSecurityHeaders(home.headers));
  results.push(checkOgTags(home.body));
  results.push(checkJsonLd(home.body));
  results.push(await safe("favicon", () => checkFavicon(get, base, home.body)));
  return results;
}

module.exports = { checkSite, checkEmailDns };

const FLAGS = ["url", "domain", "dkim-selector"];
const USAGE = "usage: preflight.cjs --url <https://site> [--domain <example.com>] [--dkim-selector <selector>]";

async function main(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i].startsWith("--") || argv[i + 1] === undefined) throw new Error(USAGE);
    const flag = argv[i].slice(2);
    if (!FLAGS.includes(flag)) throw new Error(`unknown flag --${flag}\n${USAGE}`);
    args[flag] = argv[i + 1];
  }
  if (!args.url && !args.domain) throw new Error(USAGE);
  const results = [];
  if (args.url) results.push(...(await checkSite(args.url)));
  if (args.domain) results.push(...(await checkEmailDns(args.domain, { dkimSelector: args["dkim-selector"] })));
  process.stdout.write(`${JSON.stringify({ results }, null, 2)}\n`);
  return results.some((r) => r.status === "fail") ? 1 : 0;
}

if (require.main === module) {
  main(process.argv.slice(2)).then(
    (code) => { process.exitCode = code; },
    (e) => { process.stderr.write(`${e.message}\n`); process.exitCode = 2; },
  );
}

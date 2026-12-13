const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const { checkSite, checkEmailDns } = require("./preflight.cjs");

// Serves `routes` ({ "/path": { status, body, headers } }); "*" is the fallback, else 404.
async function serve(routes) {
  const server = http.createServer((req, res) => {
    const path = req.url.split("?")[0];
    const route = routes[path] || routes["*"] || { status: 404, body: "not found" };
    res.writeHead(route.status || 200, { "content-type": "text/html", ...(route.headers || {}) });
    res.end(route.body || "");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, close: () => new Promise((resolve) => server.close(resolve)) };
}

function byId(results, id) {
  const r = results.find((x) => x.id === id);
  assert.ok(r, `no result with id ${id}`);
  return r;
}

test("robots.txt that blocks the whole site fails", async (t) => {
  const site = await serve({
    "/": { body: "<html></html>" },
    "/robots.txt": { body: "User-agent: *\nDisallow: /\n", headers: { "content-type": "text/plain" } },
  });
  t.after(site.close);
  const results = await checkSite(site.url);
  assert.equal(byId(results, "robots").status, "fail");
});

test("site that answers 200 for unknown paths fails the 404 check", async (t) => {
  const site = await serve({ "*": { body: "<html>home</html>" } });
  t.after(site.close);
  const results = await checkSite(site.url);
  assert.equal(byId(results, "not-found").status, "fail");
});

test("robots.txt served as an HTML page counts as missing", async (t) => {
  const site = await serve({ "*": { body: "<!doctype html><html>app shell</html>" } });
  t.after(site.close);
  const results = await checkSite(site.url);
  assert.equal(byId(results, "robots").status, "missing");
});

test("sitemap listed in robots.txt with a dead URL fails", async (t) => {
  const routes = { "/": { body: "<html></html>" }, "/about": { body: "<html></html>" } };
  const site = await serve(routes);
  t.after(site.close);
  const text = { "content-type": "text/plain" };
  routes["/robots.txt"] = { body: `User-agent: *\nAllow: /\nSitemap: ${site.url}/sm.xml\n`, headers: text };
  routes["/sm.xml"] = {
    body: `<?xml version="1.0"?><urlset><url><loc>${site.url}/about</loc></url><url><loc>${site.url}/gone</loc></url></urlset>`,
    headers: { "content-type": "application/xml" },
  };
  const results = await checkSite(site.url);
  const sitemap = byId(results, "sitemap");
  assert.equal(sitemap.status, "fail");
  assert.match(sitemap.detail, /\/gone/);
});

test("homepage missing og:image fails the OG check and names the tag", async (t) => {
  const site = await serve({
    "/": { body: `<html><head><meta content="Acme" property="og:title"><meta property='og:description' content='Widgets'></head></html>` },
  });
  t.after(site.close);
  const og = byId(await checkSite(site.url), "og-tags");
  assert.equal(og.status, "fail");
  assert.match(og.detail, /og:image/);
  assert.doesNotMatch(og.detail, /og:title/);
});

test("JSON-LD block that does not parse fails", async (t) => {
  const site = await serve({
    "/": { body: `<html><head>
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Acme"}</script>
      <script type="application/ld+json">{"@type":"WebSite", "name": "Acme",}</script>
    </head></html>` },
  });
  t.after(site.close);
  const ld = byId(await checkSite(site.url), "json-ld");
  assert.equal(ld.status, "fail");
  assert.match(ld.detail, /block 2/);
});

test("declared favicon that 404s fails", async (t) => {
  const site = await serve({ "/": { body: `<html><head><link rel="shortcut icon" href="/static/icon.png"></head></html>` } });
  t.after(site.close);
  const icon = byId(await checkSite(site.url), "favicon");
  assert.equal(icon.status, "fail");
  assert.match(icon.detail, /static\/icon\.png/);
});

test("missing security headers fail and are named; CSP frame-ancestors counts as frame protection", async (t) => {
  const site = await serve({
    "/": { body: "<html></html>", headers: { "x-content-type-options": "nosniff" } },
    "/b": { body: "<html></html>", headers: {
      "strict-transport-security": "max-age=63072000", "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'self'; frame-ancestors 'none'",
    } },
  });
  t.after(site.close);
  const bad = byId(await checkSite(site.url), "security-headers");
  assert.equal(bad.status, "fail");
  assert.match(bad.detail, /strict-transport-security/);
  assert.match(bad.detail, /content-security-policy/);
  assert.doesNotMatch(bad.detail, /x-content-type-options/);
  const good = byId(await checkSite(`${site.url}/b`), "security-headers");
  assert.equal(good.status, "pass");
});

test("plain-http origin that does not redirect to https fails; one that does passes", async (t) => {
  const site = await serve({ "/": { body: "<html></html>" } });
  const redirecting = await serve({ "*": { status: 301, headers: { location: "https://example.test/" } } });
  t.after(site.close);
  t.after(redirecting.close);
  const noRedirect = byId(await checkSite(site.url, { httpUrl: site.url }), "https-redirect");
  assert.equal(noRedirect.status, "fail");
  const ok = byId(await checkSite(site.url, { httpUrl: redirecting.url }), "https-redirect");
  assert.equal(ok.status, "pass");
});

// Fake of dns.promises.resolveTxt: records are arrays of string chunks; unknown names throw ENOTFOUND.
function fakeResolver(zone) {
  return async (name) => {
    if (!zone[name]) throw Object.assign(new Error(`queryTxt ENOTFOUND ${name}`), { code: "ENOTFOUND" });
    return zone[name].map((r) => [r]);
  };
}

test("two SPF records fail, absent DMARC is missing, DKIM without a selector needs evidence", async () => {
  const resolveTxt = fakeResolver({
    "acme.test": ["v=spf1 include:_spf.google.com ~all", "google-site-verification=abc", "v=spf1 include:sendgrid.net ~all"],
  });
  const results = await checkEmailDns("acme.test", { resolveTxt });
  assert.equal(byId(results, "spf").status, "fail");
  assert.equal(byId(results, "dmarc").status, "missing");
  assert.equal(byId(results, "dkim").status, "needs-evidence");
});

test("CLI prints JSON results and exits 1 when anything fails", async (t) => {
  const { execFile } = require("node:child_process");
  const site = await serve({ "*": { body: "<html>soft 404 everywhere</html>" } });
  t.after(site.close);
  const run = await new Promise((resolve) => {
    execFile(process.execPath, [require.resolve("./preflight.cjs"), "--url", site.url], (err, stdout) =>
      resolve({ code: err ? err.code : 0, stdout }));
  });
  assert.equal(run.code, 1);
  const out = JSON.parse(run.stdout);
  assert.equal(out.results.find((r) => r.id === "not-found").status, "fail");
});

test("a hung origin produces fail results within the timeout instead of hanging or throwing", async (t) => {
  const server = http.createServer(() => {}); // accepts, never responds
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = `http://127.0.0.1:${server.address().port}`;
  const started = Date.now();
  const results = await checkSite(url, { httpUrl: url, timeoutMs: 200 });
  assert.ok(Date.now() - started < 5000, "took too long");
  const robots = byId(results, "robots");
  assert.equal(robots.status, "fail");
  assert.match(robots.detail, /timed out/);
});

test("robots.txt group listing * alongside another agent still blocks everything", async (t) => {
  const text = { "content-type": "text/plain" };
  const site = await serve({
    "/": { body: "<html></html>" },
    "/robots.txt": { body: "User-agent: *\nUser-agent: Googlebot\nDisallow: /*\n", headers: text },
  });
  t.after(site.close);
  assert.equal(byId(await checkSite(site.url), "robots").status, "fail");
});

test("homepage marked noindex by header or meta tag fails", async (t) => {
  const site = await serve({
    "/": { body: "<html></html>", headers: { "x-robots-tag": "noindex, nofollow" } },
    "/m": { body: `<html><head><meta name="robots" content="noindex"></head></html>` },
    "/ok": { body: `<html><head><meta name="robots" content="index, follow"></head></html>` },
  });
  t.after(site.close);
  assert.equal(byId(await checkSite(site.url), "noindex").status, "fail");
  assert.equal(byId(await checkSite(`${site.url}/m`), "noindex").status, "fail");
  assert.equal(byId(await checkSite(`${site.url}/ok`), "noindex").status, "pass");
});

test("favicon.ico answered by an HTML catch-all counts as missing", async (t) => {
  const site = await serve({ "*": { body: "<!doctype html><html>app shell</html>" } });
  t.after(site.close);
  assert.equal(byId(await checkSite(site.url), "favicon").status, "missing");
});

test("revoked DKIM key (empty p=) is missing and duplicate DMARC records fail", async () => {
  const resolveTxt = fakeResolver({
    "acme.test": ["v=spf1 include:_spf.google.com ~all"],
    "_dmarc.acme.test": ["v=DMARC1; p=reject", "v=DMARC1; p=none"],
    "s1._domainkey.acme.test": ["v=DKIM1; k=rsa; p="],
  });
  const results = await checkEmailDns("acme.test", { resolveTxt, dkimSelector: "s1" });
  assert.equal(byId(results, "spf").status, "pass");
  assert.equal(byId(results, "dmarc").status, "fail");
  assert.equal(byId(results, "dkim").status, "missing");
});

test("a DNS server failure becomes a fail result instead of throwing", async () => {
  const resolveTxt = async (name) => {
    throw Object.assign(new Error(`queryTxt ESERVFAIL ${name}`), { code: "ESERVFAIL" });
  };
  const results = await checkEmailDns("acme.test", { resolveTxt });
  assert.equal(byId(results, "spf").status, "fail");
  assert.match(byId(results, "spf").detail, /ESERVFAIL/);
  assert.equal(byId(results, "dmarc").status, "fail");
});

// Every check must be able to pass: guards against a check that can only ever report problems.
test("a well-configured site passes every check", async (t) => {
  const routes = {};
  const site = await serve(routes);
  const redirecting = await serve({ "*": { status: 301, headers: { location: "https://example.test/" } } });
  t.after(site.close);
  t.after(redirecting.close);
  Object.assign(routes, {
    "/": {
      headers: {
        "strict-transport-security": "max-age=63072000", "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'self'; frame-ancestors 'none'",
      },
      body: `<html><head>
        <meta name="robots" content="index, follow">
        <meta property="og:title" content="Acme"><meta property="og:description" content="Widgets">
        <meta property="og:image" content="${site.url}/og.png">
        <link rel="icon" href="/icon.png">
        <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Acme"}</script>
      </head></html>`,
    },
    "/robots.txt": { body: `User-agent: *\nDisallow: /admin\nSitemap: ${site.url}/sitemap.xml\n`, headers: { "content-type": "text/plain" } },
    "/sitemap.xml": { body: `<urlset><url><loc>${site.url}/</loc></url></urlset>`, headers: { "content-type": "application/xml" } },
    "/icon.png": { body: "PNG", headers: { "content-type": "image/png" } },
  });
  const results = await checkSite(site.url, { httpUrl: redirecting.url });
  const notPassing = results.filter((r) => r.status !== "pass");
  assert.deepEqual(notPassing, []);
  assert.equal(results.length, 9);
});

test("well-configured email DNS passes SPF, DMARC and DKIM", async () => {
  const resolveTxt = fakeResolver({
    "acme.test": ["v=spf1 include:_spf.google.com ~all"],
    "_dmarc.acme.test": ["v=DMARC1; p=quarantine; rua=mailto:d@acme.test"],
    "s1._domainkey.acme.test": ["v=DKIM1; k=rsa; p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC"],
  });
  const results = await checkEmailDns("acme.test", { resolveTxt, dkimSelector: "s1" });
  assert.deepEqual(results.map((r) => r.status), ["pass", "pass", "pass"]);
});

test("sitemap URLs on another host are not fetched", async (t) => {
  let otherHits = 0;
  const other = http.createServer((req, res) => { otherHits++; res.end("x"); });
  await new Promise((resolve) => other.listen(0, "127.0.0.1", resolve));
  t.after(() => other.close());
  const routes = { "/": { body: "<html></html>" } };
  const site = await serve(routes);
  t.after(site.close);
  routes["/sitemap.xml"] = {
    body: `<urlset><url><loc>${site.url}/</loc></url><url><loc>http://localhost:${other.address().port}/x</loc></url></urlset>`,
    headers: { "content-type": "application/xml" },
  };
  const sitemap = byId(await checkSite(site.url), "sitemap");
  assert.equal(otherHits, 0);
  assert.equal(sitemap.status, "pass");
  assert.match(sitemap.detail, /1 on another host/);
});

test("CLI rejects an unknown flag instead of silently ignoring it", async () => {
  const { execFile } = require("node:child_process");
  const run = await new Promise((resolve) => {
    execFile(process.execPath, [require.resolve("./preflight.cjs"), "--domain", "acme.test", "--dkim_selector", "s1"],
      (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stderr }));
  });
  assert.equal(run.code, 2);
  assert.match(run.stderr, /unknown flag --dkim_selector/);
});

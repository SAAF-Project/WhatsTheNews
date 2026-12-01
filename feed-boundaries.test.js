import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import dns from "node:dns";
import https from "node:https";
import { spawnSync } from "node:child_process";
import { buildReport, fetchFeed, parseFeed, renderHtml, server } from "./server.js";

const fixture = (name) => fs.readFileSync(new URL(`./test-support/feeds/synthetic.${name}.xml`, import.meta.url), "utf8");
const feed = { key: "fixture", label: "Synthetisch", url: "https://news.example/feed" };

test("test process strips keys and denies fetch, DNS and TCP without contacting a host", async () => {
  assert.equal(process.env.ANTHROPIC_API_KEY, undefined);
  assert.equal(server.listening, false);
  await assert.rejects(fetch("https://news.example/blocked"), /network access is disabled/);
  assert.throws(() => dns.lookup("news.example", () => {}), /network access is disabled/);
  assert.throws(() => net.connect(443, "192.0.2.1"), /network access is disabled/);
  assert.throws(() => https.get("https://news.example/blocked"), /network access is disabled/);
});

test("import does not load credentials from a developer env file or start the server", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "news-import-"));
  try {
    fs.writeFileSync(path.join(directory, ".env"), "ANTHROPIC_API_KEY=synthetic-not-a-real-key\n");
    const env = { ...process.env };
    delete env.ANTHROPIC_API_KEY;
    const result = spawnSync(process.execPath, ["--input-type=module", "-e",
      `const app = await import(${JSON.stringify(new URL("./server.js", import.meta.url).href)});
       if (process.env.ANTHROPIC_API_KEY !== undefined || app.server.listening) process.exit(2);`],
      { cwd: directory, env, encoding: "utf8", timeout: 5000 });
    assert.equal(result.status, 0, result.stderr);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("synthetic RSS and Atom preserve source, date, plain text and HTTPS links", () => {
  const rss = parseFeed(fixture("rss"), feed.label);
  const atom = parseFeed(fixture("atom"), feed.label);
  assert.equal(rss.length, 1);
  assert.equal(atom.length, 1);
  assert.equal(rss[0].source, feed.label);
  assert.equal(rss[0].publishedAt.toISOString(), "2026-11-23T08:00:00.000Z");
  assert.equal(rss[0].summary, "Synthetische controle van regelgeving.");
  assert.equal(rss[0].link, "https://news.example/fixture?x=1&y=2");
  assert.equal(atom[0].link, "https://news.example/atom?x=1&y=2");
});

test("active, relative, credential-bearing and malformed feed links are omitted", () => {
  for (const link of ["javascript:alert(1)", "data:text/html,payload", "file:///fixture", "/relative", "https://name:password@news.example/x", "not a url"]) {
    for (const type of ["rss", "atom"]) {
      const xml = fixture(type).replace(/https:\/\/news\.example\/(?:fixture|atom)\?x=1&amp;y=2/, link);
      assert.deepEqual(parseFeed(xml, feed.label), [], `${type}: ${link}`);
    }
  }
});

test("empty valid feed differs from HTML, blank or truncated source", () => {
  assert.deepEqual(parseFeed("<rss><channel></channel></rss>", feed.label), []);
  assert.deepEqual(parseFeed('<?xml version="1.0"?><!-- notice --><rss><channel/></rss><!-- end -->', feed.label), []);
  for (const xml of ["", "<html>Service unavailable</html>", "<rss><channel>",
    "<html><rss><channel/></rss></html>", "<!-- <rss><channel/></rss> -->",
    "<rss><channel/></rss><broken", "<rss><channel><item></channel></rss>",
    "<rss/><rss/>", '<!DOCTYPE rss SYSTEM "file:///fixture"><rss/>']) {
    assert.throws(() => parseFeed(xml, feed.label), /RSS\/Atom/);
  }
});

test("link entities are decoded once during RSS/Atom extraction and never again during rendering", () => {
  for (const type of ["rss", "atom"]) {
    for (const entity of ["amp", "quot", "#39"]) {
      const xml = fixture(type).replace("?x=1&amp;y=2", `?q=a&amp;${entity};b`);
      const item = parseFeed(xml, feed.label)[0];
      assert.ok(item.link.endsWith(`?q=a&${entity};b`));
      const report = buildReport([{ feed, items: [{ ...item, publishedAt: new Date() }], error: null }]);
      assert.ok(renderHtml(report).includes('href="' + item.link.replaceAll("&", "&amp;") + '"'));
    }
  }
});

test("commented-out items are not treated as source articles", () => {
  const body = fixture("rss").match(/<item>[\s\S]*?<\/item>/)[0];
  assert.deepEqual(parseFeed(`<rss><channel><!-- ${body} --></channel></rss>`, feed.label), []);
});

test("fetch success parses only mocked bytes and passes the abort signal", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    return { ok: true, text: async () => fixture("rss") };
  });
  const result = await fetchFeed(feed);
  assert.equal(result.error, null);
  assert.equal(result.items.length, 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, feed.url);
  assert.ok(calls[0].options.signal instanceof AbortSignal);
});

test("HTTP, transport and invalid body failures remain visible source errors", async (t) => {
  const fake = t.mock.method(globalThis, "fetch");
  for (const response of [
    async () => ({ ok: false, status: 503 }),
    async () => { throw new Error("synthetic timeout"); },
    async () => ({ ok: true, text: async () => "<html>Service unavailable</html>" }),
  ]) {
    fake.mock.mockImplementation(response);
    const result = await fetchFeed(feed);
    assert.deepEqual(result.items, []);
    assert.ok(result.error);
    const report = buildReport([result]);
    assert.equal(report.failedSources.length, 1);
    assert.match(renderHtml(report), /Bronnen met fouten/);
  }
});

test("future and stale articles are excluded from the selected time window", () => {
  const base = parseFeed(fixture("rss"), feed.label)[0];
  const now = new Date();
  const items = [
    { ...base, title: "current", publishedAt: now },
    { ...base, title: "future", publishedAt: new Date(now.getTime() + 86400000) },
    { ...base, title: "old", publishedAt: new Date(now.getTime() - 86400000 * 40) },
  ];
  const report = buildReport([{ feed, items, error: null }], { days: 7 });
  assert.equal(report.totalItems, 1);
  assert.equal(report.categories[0][1][0].title, "current");
});

test("rendering escapes article, category, error and model text and rejects unsafe hrefs", () => {
  const item = { source: feed.label, title: "<script>alert(1)</script>", summary: '<img src=x onerror="payload">',
    link: "javascript:alert(1)", publishedAt: new Date(), category: "<category>" };
  const report = buildReport([{ feed, items: [item], error: "<failure>" }]);
  for (const summaryMode of [false, true]) {
    report.displayMode = summaryMode ? "summary" : "articles";
    report.summaries = new Map([[item.category, "<script>model text</script>"]]);
    const html = renderHtml(report);
    assert.doesNotMatch(html, /href="javascript:|<script>alert|<script>model text|<img src=x/);
    assert.match(html, /&lt;category&gt;/);
    assert.match(html, /&lt;failure&gt;/);
    assert.match(html, /href="#"/);
  }
});

async function requestReport(query) {
  const response = {
    writeHead(code) { this.code = code; },
    end(body) { this.body = body; },
  };
  await server.listeners("request")[0](
    { url: "/report?categorizationMode=keywords&" + query, method: "GET", headers: { host: "localhost" } },
    response,
  );
  return response;
}

test("unsupported feed keys reject the whole selection before fetching", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch");
  for (const query of ["feeds=absent", "feeds=afm&feeds=absent", "feeds=afm&feeds=AFM", "feeds=AFM&feeds=afm"]) {
    assert.equal((await requestReport(query)).code, 400);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("the report distinguishes unavailable, partial and successfully empty feeds", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => ({ ok: false, status: 503 }));
  const unavailable = await requestReport("feeds=afm");
  assert.equal(unavailable.code, 502);
  assert.match(unavailable.body, /Brondekking ontbreekt/);
  assert.doesNotMatch(unavailable.body, /<h2>Geen resultaten<\/h2>|<strong>AFM<\/strong>: 0 artikelen/);

  const ok = { ok: true, text: async () => "<rss><channel/></rss>" };
  fetch.mock.mockImplementation((url) => url.includes("afm.nl") ? ok : { ok: false, status: 503 });
  const partial = await requestReport("feeds=dnb&feeds=afm");
  assert.equal(partial.code, 200);
  assert.match(partial.body, /Brondekking is gedeeltelijk/);
  assert.match(partial.body, /<strong>DNB<\/strong>: niet beschikbaar/);
  assert.match(partial.body, /<strong>AFM<\/strong>: 0 artikelen/);
  assert.doesNotMatch(partial.body, /<h2>Geen resultaten<\/h2>/);

  const empty = await requestReport("feeds=afm");
  assert.equal(empty.code, 200);
  assert.match(empty.body, /<h2>Geen resultaten<\/h2>/);
});

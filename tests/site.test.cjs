const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { JSDOM, VirtualConsole } = require("jsdom");
const root = path.resolve(__dirname, "..");

async function openPage(t, page = "/", scenario = {}) {
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, "http://localhost").pathname;
    if (pathname === "/bio/" || pathname === "/bio") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(await fs.readFile(path.join(root, "bio", "index.html")));
      return;
    }
    if (pathname === "/bio/posts/posts.json" && scenario.index) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(scenario.index));
      return;
    }
    if (pathname.startsWith("/bio/posts/") && scenario.bioPost) {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end(scenario.bioPost);
      return;
    }
    if (pathname === "/posts/posts.json" && scenario.index) {
      res.writeHead(scenario.status || 200, {
        "Content-Type": "application/json",
      });
      res.end(JSON.stringify(scenario.index));
      return;
    }
    if (pathname.endsWith(".md") && scenario.missingPost) {
      res.writeHead(404);
      res.end("Missing article");
      return;
    }
    if (scenario.delay && pathname === "/posts/posts.json")
      await new Promise((r) => setTimeout(r, scenario.delay));
    try {
      const data = await fs.readFile(
        path.join(root, pathname === "/" ? "index.html" : pathname),
      );
      res.writeHead(200, {
        "Content-Type": pathname.endsWith(".js")
          ? "text/javascript"
          : pathname.endsWith(".css")
            ? "text/css"
            : pathname.endsWith(".json")
              ? "application/json"
              : pathname.endsWith(".md")
                ? "text/plain"
                : "text/html",
      });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => errors.push(e.message));
  vc.on("error", (e) => errors.push(String(e)));
  const dom = await JSDOM.fromURL(origin + page, {
    resources: "usable",
    runScripts: "dangerously",
    virtualConsole: vc,
    beforeParse(window) {
      window.fetch = (url, options) => fetch(new URL(url, origin), options);
      window.AbortSignal = AbortSignal;
      window.AbortController = AbortController;
    },
  });
  t.after(async () => {
    dom.window.close();
    await new Promise((r) => server.close(r));
  });
  return { dom, document: dom.window.document, errors };
}
async function ready(doc, selector) {
  const start = Date.now();
  while (doc.querySelector(selector)?.getAttribute("aria-busy") !== "false") {
    if (Date.now() - start > 3000)
      throw new Error("Page did not finish loading");
    await new Promise((r) => setTimeout(r, 20));
  }
}

test("homepage renders both posts newest first and preserves required content", async (t) => {
  const { document: d, errors } = await openPage(t);
  await ready(d, "#posts-container");
  const links = [...d.querySelectorAll("#posts-container a.entry")];
  assert.equal(links.length, 2);
  assert.match(links[0].href, /why-im-building-sunny$/);
  assert.match(links[1].textContent, /Software at the Speed of Thought/);
  assert.equal(d.querySelectorAll(".question").length, 3);
  assert.match(d.body.textContent, /How do we age\?/);
  assert.doesNotMatch(
    d.body.textContent,
    /How do minds bloom|How do our bodies heal|Mental health, tended/,
  );
  assert.equal(d.querySelectorAll(".packet").length, 6);
  assert.equal(d.querySelectorAll(".stop").length, 7);
  const who = d.querySelector("#path #who-dpih");
  assert.match(who.textContent, /Core Architect, WHO–ITU DPI-H Working Group/);
  assert.match(who.closest(".stop").textContent, /Technical Architect/);
  assert.match(
    d.querySelector("#path .experience-service").textContent,
    /Avanti Fellows mentor; National Service Scheme operations/,
  );
  assert.doesNotMatch(
    d.querySelector("#pressed").textContent,
    /Avanti Fellows/,
  );
  assert.deepEqual(
    [...who.querySelectorAll("a")].map((link) => link.href),
    [
      "https://www.who.int/news-room/articles-detail/call-for-public-comments-and-invitation-to-review",
      "https://smart.who.int/ra/architects_guide.html",
    ],
  );
  const founder = d.querySelector(".stop:first-child .stop-what");
  assert.match(founder.textContent, /Founder\s*·\s*Sunny/);
  assert.equal(founder.querySelector("a").href, "https://mysunny.world/");
  assert.doesNotMatch(
    d.body.textContent,
    /the seed|still in bloom|have tended|everything grows|still growing/i,
  );
  assert.equal(d.querySelectorAll("#pressed .tile").length, 6);
  assert.equal(d.querySelectorAll("#pressed .page-scrap").length, 0);
  const preprint = d.querySelector("#pressed .tile:first-child");
  assert.equal(preprint.href, "https://zenodo.org/records/24774771");
  assert.match(
    preprint.textContent,
    /Can we make stomach and pancreatic tumors easier to target/,
  );
  assert.match(preprint.textContent, /Zenodo preprint/);
  assert.equal(d.querySelector('nav a[href="#talks"]').textContent, "Talks");
  assert.equal(d.querySelector('nav a[href="bio/"]').textContent, "Bio");
  assert.ok(d.querySelector('#growing a[href="bio/"]'));
  assert.equal(d.querySelectorAll(".photo-band img").length, 2);
  for (const img of d.querySelectorAll(".photo-band img"))
    assert.equal(img.getAttribute("alt"), "");
  assert.match(
    d.querySelector("#growing").textContent,
    /how cells make\s+energy/,
  );
  assert.match(d.querySelector("#growing").textContent, /Why cells die/);
  assert.doesNotMatch(
    d.querySelector("#growing").textContent,
    /solvable engineering problem|Medicine’s ceiling/,
  );
  assert.equal(d.querySelectorAll("#talks article").length, 3);
  assert.deepEqual(
    [...d.querySelectorAll("#talks article")].map((talk) =>
      [...talk.querySelectorAll("a")].map((link) => link.textContent.trim()),
    ),
    [["Recording"], ["Recording"], ["Recap", "Event"]],
  );
  assert.deepEqual(errors, []);
});
test("Writing and Questions use the same content width and horizontal spacing", async (t) => {
  const { dom, document: d } = await openPage(t);
  await ready(d, "#posts-container");
  const writing = dom.window.getComputedStyle(d.querySelector("#writing"));
  const questions = dom.window.getComputedStyle(d.querySelector("#growing"));
  for (const property of [
    "maxWidth",
    "paddingLeft",
    "paddingRight",
    "marginLeft",
    "marginRight",
  ]) {
    assert.equal(writing[property], questions[property], property);
  }
});
test("article renders full Sunny text and older-post navigation", async (t) => {
  const { document: d, errors } = await openPage(
    t,
    "/article.html?post=why-im-building-sunny",
  );
  await ready(d, "#article-content");
  assert.equal(d.querySelector("h1").textContent, "Why I’m building Sunny");
  assert.equal(d.querySelector(".leaf-subtitle"), null);
  assert.ok(d.querySelector('meta[name="description"]').content.trim());
  assert.match(
    d.querySelector("#article-content").textContent,
    /My grandmother is my home/,
  );
  assert.match(
    d.querySelector("#article-content").textContent,
    /makes more things possible for her/,
  );
  assert.doesNotMatch(
    d.querySelector("#article-content").textContent,
    /sets spending limits|HR interview|dedicate Sunny/,
  );
  assert.match(
    d.querySelector("#article-nav a").href,
    /software-at-the-speed-of-thought$/,
  );
  assert.deepEqual(errors, []);
});
test("existing article still renders images and newer-post navigation", async (t) => {
  const { document: d } = await openPage(
    t,
    "/article.html?post=software-at-the-speed-of-thought",
  );
  await ready(d, "#article-content");
  assert.equal(d.querySelectorAll("#article-content img").length, 2);
  assert.match(
    d.querySelector("#article-nav a").href,
    /why-im-building-sunny$/,
  );
});
test("empty index has a deliberate empty state", async (t) => {
  const { document: d } = await openPage(t, "/", { index: [] });
  await ready(d, "#posts-container");
  assert.match(
    d.querySelector("#posts-container").textContent,
    /No notes here yet/,
  );
});
test("failed index has a retry action, not a fake article", async (t) => {
  const scenario = { index: { error: "unavailable" }, status: 503 };
  const { document: d } = await openPage(t, "/", scenario);
  await ready(d, "#posts-container");
  assert.match(
    d.querySelector("#posts-container").textContent,
    /couldn’t open the notebook/,
  );
  const retry = d.querySelector("#posts-container button");
  assert.ok(retry);
  delete scenario.index;
  delete scenario.status;
  retry.click();
  await ready(d, "#posts-container");
  assert.equal(d.querySelectorAll("a.entry").length, 2);
});
test("a missing article response shows recovery instead of rendering server error text", async (t) => {
  const { document: d } = await openPage(
    t,
    "/article.html?post=why-im-building-sunny",
    { missingPost: true },
  );
  await ready(d, "#article-content");
  assert.match(
    d.querySelector("#article-content").textContent,
    /couldn’t open this page/,
  );
  assert.doesNotMatch(
    d.querySelector("#article-content").textContent,
    /Missing article/,
  );
  assert.ok(d.querySelector('#article-content a[href="index.html#writing"]'));
});
test("unknown article offers a way back", async (t) => {
  const { document: d } = await openPage(t, "/article.html?post=unknown");
  await ready(d, "#article-content");
  assert.match(
    d.querySelector("#article-content").textContent,
    /couldn’t open this page/,
  );
});
test("loading state is visible while the index is pending", async (t) => {
  const { document: d } = await openPage(t, "/", { delay: 250 });
  assert.equal(
    d.querySelector("#posts-container").getAttribute("aria-busy"),
    "true",
  );
  assert.match(
    d.querySelector("#posts-container").textContent,
    /Opening the notebook/,
  );
  await ready(d, "#posts-container");
});
test("bio page lists bio posts from its own folder and has an empty state", async (t) => {
  const { document: d, errors } = await openPage(t, "/bio/");
  await ready(d, "#posts-container");
  assert.equal(d.querySelector("h1").textContent, "Bio.");
  assert.match(
    d.querySelector("#posts-container").textContent,
    /No notes here yet/,
  );
  assert.ok(d.querySelector('link[rel="stylesheet"][href="../forest.css"]'));
  assert.ok(d.querySelector('script[src="../blog.js"]'));
  assert.deepEqual(errors, []);
});
test("bio page renders a bio post and links articles inside bio/", async (t) => {
  const index = ["cells-first.md"];
  const { document: d, errors } = await openPage(t, "/bio/", {
    index,
    bioPost:
      "---\ntitle: Cells first\ndate: 2026-12-01\ncategory: Bio\n---\n\nStart with the cell.",
  });
  await ready(d, "#posts-container");
  const links = [...d.querySelectorAll("#posts-container a.entry")];
  assert.equal(links.length, 1);
  assert.match(links[0].href, /\/bio\/article\.html\?post=cells-first$/);
  assert.match(links[0].textContent, /Cells first/);
  assert.deepEqual(errors, []);
});
test("bio article page reads bio posts and links back to Bio", async (t) => {
  const { document: d, errors } = await openPage(
    t,
    "/bio/article.html?post=cells-first",
    {
      index: ["cells-first.md"],
      bioPost:
        "---\ntitle: Cells first\ndate: 2026-12-01\ncategory: Bio\n---\n\nStart with the cell.",
    },
  );
  await ready(d, "#article-content");
  assert.equal(d.querySelector("h1").textContent, "Cells first");
  assert.match(
    d.querySelector("#article-content").textContent,
    /Start with the cell/,
  );
  assert.equal(d.title, "Cells first · busybeaver");
  assert.ok(d.querySelector('a[href="index.html#writing"]'));
  assert.deepEqual(errors, []);
});

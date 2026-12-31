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
      // jsdom has no native modal dialog implementation.
      if ("dialog" in scenario)
        window.HTMLDialogElement.prototype.showModal = scenario.dialog
          ? function () {
              this.open = true;
            }
          : undefined;
      if (scenario.mobile)
        window.matchMedia = () => ({ matches: true, addEventListener() {} });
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

test("homepage leads with research and two more pieces and preserves required content", async (t) => {
  const { document: d, errors } = await openPage(t);
  await ready(d, "#posts-container");
  const links = [...d.querySelectorAll("#posts-container a.entry")];
  assert.equal(links.length, 3);
  assert.equal(links[0].getAttribute("href"), "findings.html");
  assert.ok(links[0].querySelector('img[src="assets/microscope.webp"]'));
  assert.equal(d.querySelectorAll("#writing .other-writing .entry").length, 2);
  assert.match(links[2].href, /building-sunny$/);
  assert.ok(d.querySelector('#main-nav a[href="writing.html"]'));
  assert.ok(d.querySelector('#main-nav a[href="#hello"]:not(.pill)'));
  assert.equal(d.querySelector("#talks img"), null);
  assert.equal(d.querySelectorAll("#talks a").length, 4);
  assert.doesNotMatch(
    d.body.textContent,
    /quite lazy|\bI['’](?:m|ve|d|ll)\b|\d+ min read/i,
  );
  assert.equal(d.querySelectorAll("#projects .project").length, 6);
  for (const project of d.querySelectorAll("#projects .project")) {
    assert.ok(
      project.querySelector(".project-detail a").href.startsWith("https://"),
    );
    assert.ok(project.querySelector("p").textContent.trim().length > 60);
  }
  assert.equal(d.querySelectorAll("#experience .roles li").length, 5);
  const who = d.querySelector("#experience #who-dpih");
  assert.match(who.textContent, /core architect in the WHO–ITU/i);
  assert.equal(d.querySelectorAll("#cdpi p").length, 2);
  assert.equal(
    d.querySelectorAll("#experience .roles li:nth-child(2) p").length,
    2,
  );
  assert.deepEqual(
    [...who.querySelectorAll("a")].map((link) => link.href),
    [
      "https://www.who.int/news-room/articles-detail/call-for-public-comments-and-invitation-to-review",
      "https://smart.who.int/ra/architects_guide.html",
    ],
  );
  const founder = d.querySelector("#experience .roles li:first-child");
  assert.match(founder.textContent, /Sunny\s*Founder/);
  assert.equal(founder.querySelector("a").href, "https://mysunny.world/");
  assert.doesNotMatch(
    d.body.textContent,
    /the seed|still in bloom|have tended|everything grows|still growing|the walk/i,
  );
  const latest = d.querySelector("#writing .other-writing a.entry");
  assert.equal(latest.getAttribute("href"), "fave-things-of-2026.html");
  assert.equal(
    latest.querySelector(".entry-title").textContent,
    "fave things of 2026",
  );
  await fs.access(path.join(root, latest.getAttribute("href")));
  const findings = d.querySelector('#writing a[href="findings.html"]');
  assert.match(
    findings.textContent.replace(/\s+/g, " "),
    /Solving rare diseases and cancer/,
  );
  assert.equal(
    d.querySelectorAll('#writing a[href^="https://github.com/Anusree-J/bio"]')
      .length,
    0,
  );
  assert.equal(d.querySelectorAll("#papers .covers a").length, 10);
  assert.deepEqual(
    [...d.querySelectorAll("header nav a")].map((a) => a.textContent.trim()),
    [
      "Findings",
      "Projects",
      "Writing",
      "Bookshelf",
      "Experience",
      "Play",
      "Contact",
    ],
  );
  assert.equal(d.querySelectorAll("#connections .tile").length, 8);
  assert.ok(d.querySelector('#connections a[href="connections.html"]'));
  assert.doesNotMatch(
    d.body.textContent,
    /search for meaning\.|Say hello|word puzzles and poker/,
  );
  assert.equal(d.querySelectorAll("#talks .talk").length, 3);
  assert.ok(d.querySelector('#hello a[href="https://github.com/Anusree-J"]'));
  assert.doesNotMatch(d.documentElement.innerHTML, /—/);
  assert.deepEqual(errors, []);
});
test("the homepage preview stays broad while the research article retains its specific evidence", async (t) => {
  const { document: home } = await openPage(t);
  await ready(home, "#posts-container");
  const { document: research } = await openPage(t, "/findings.html");
  const preview = home.querySelector('#writing a[href="findings.html"]');
  const overview = research.querySelector("#overview");
  for (const page of [home, research]) {
    const copy =
      page.body.textContent +
      " " +
      page.querySelector('meta[name="description"]').content;
    assert.doesNotMatch(copy, /\b(?:10|ten)[\s‐‑–-]+days?\b/i);
  }
  assert.match(preview.textContent, /AI/);
  assert.match(preview.textContent, /public data/i);
  assert.match(preview.textContent, /five/i);
  assert.doesNotMatch(
    preview.textContent,
    /57,699|1,073|9\.9%|kinome|breast cancer|AKT2|PARD3/i,
  );
  assert.match(overview.querySelector(".ed-lead").textContent, /57,699/);
  assert.match(
    overview.querySelector(".ed-lead").textContent,
    /breast cancer/i,
  );
  const detail = research.getElementById("pard3").textContent;
  assert.match(detail, /breast cancer/i);
  assert.match(detail, /1,073/);
  assert.match(overview.textContent, /public data/i);
  assert.match(overview.textContent, /lab tests/i);
  assert.ok(overview.querySelector('a[href="#pard3"]'));
});

test("the menu keeps Bookshelf separate from writing and travel stamps stay with Experience", async (t) => {
  const { document: d } = await openPage(t);
  assert.equal(d.querySelector('#writing a[href="#bookshelf"]'), null);
  const link = d.querySelector('#main-nav a[href="#bookshelf"]');
  assert.equal(link.textContent.trim(), "Bookshelf");
  assert.equal(
    d.querySelector("#writing .writing-title img, #hello img"),
    null,
  );
  const image = d.querySelector("#experience .postmarks");
  const svg = await fs.readFile(
    path.join(root, image.getAttribute("src")),
    "utf8",
  );
  for (const country of [
    "Kenya",
    "Egypt",
    "Nepal",
    "Thailand",
    "Cambodia",
    "Ethiopia",
    "Singapore",
    "Sri Lanka",
    "Switzerland",
  ]) {
    assert.ok(image.alt.includes(country));
    assert.ok(svg.includes(">" + country.toUpperCase() + "</text>"));
  }
});

test("every in-page link on the homepage points at a real section", async (t) => {
  const { document: d } = await openPage(t);
  for (const link of d.querySelectorAll('a[href^="#"]')) {
    const id = link.getAttribute("href").slice(1);
    assert.ok(d.getElementById(id), `missing #${id}`);
  }
});
test("Writing and Projects share the same content edge", async (t) => {
  const { dom, document: d } = await openPage(t);
  await ready(d, "#posts-container");
  const writing = dom.window.getComputedStyle(d.querySelector("#writing"));
  const questions = dom.window.getComputedStyle(d.querySelector("#projects"));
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
    "/article.html?post=building-sunny",
  );
  await ready(d, "#article-content");
  assert.equal(d.querySelector("h1").textContent, "Building Sunny");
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
test("old Sunny links open Building Sunny and keep the reader’s place", async (t) => {
  const { document: d } = await openPage(
    t,
    "/article.html?post=why-im-building-sunny#article-content",
  );
  await ready(d, "#article-content");
  assert.equal(d.title, "Building Sunny · busybeaver");
  assert.equal(d.location.search, "?post=building-sunny");
  assert.equal(d.location.hash, "#article-content");
});
test("existing article still renders images and newer-post navigation", async (t) => {
  const { document: d } = await openPage(
    t,
    "/article.html?post=software-at-the-speed-of-thought",
  );
  await ready(d, "#article-content");
  assert.equal(d.querySelectorAll("#article-content img").length, 2);
  assert.match(
    d.querySelector("#article-nav").textContent,
    /My grandmother is my home/,
  );
  assert.match(d.querySelector("#article-nav a").href, /building-sunny$/);
});
test("empty index has a deliberate empty state", async (t) => {
  const { document: d } = await openPage(t, "/", { index: [] });
  await ready(d, "#posts-container");
  assert.match(d.querySelector("#posts-container").textContent, /No posts yet/);
});
test("failed index has a retry action, not a fake article", async (t) => {
  const scenario = { index: { error: "unavailable" }, status: 503 };
  const { document: d } = await openPage(t, "/", scenario);
  await ready(d, "#posts-container");
  assert.match(d.querySelector("#posts-container").textContent, /didn’t load/);
  const retry = d.querySelector("#posts-container button");
  assert.ok(retry);
  delete scenario.index;
  delete scenario.status;
  retry.click();
  await ready(d, "#posts-container");
  assert.equal(d.querySelectorAll("#posts-container a.entry").length, 3);
});
test("a missing article response shows recovery instead of rendering server error text", async (t) => {
  const { document: d } = await openPage(
    t,
    "/article.html?post=building-sunny",
    { missingPost: true },
  );
  await ready(d, "#article-content");
  assert.match(d.querySelector("#article-content").textContent, /didn’t load/);
  assert.doesNotMatch(
    d.querySelector("#article-content").textContent,
    /Missing article/,
  );
  assert.ok(d.querySelector('#article-content a[href="writing.html"]'));
});
test("unknown article offers a way back", async (t) => {
  const { document: d } = await openPage(t, "/article.html?post=unknown");
  await ready(d, "#article-content");
  assert.match(d.querySelector("#article-content").textContent, /didn’t load/);
});
test("loading state is visible while the index is pending", async (t) => {
  const { document: d } = await openPage(t, "/", { delay: 250 });
  assert.equal(
    d.querySelector("#posts-container").getAttribute("aria-busy"),
    "true",
  );
  assert.match(d.querySelector("#posts-container").textContent, /Loading/);
  await ready(d, "#posts-container");
});
test("bio page lists bio posts from its own folder and has an empty state", async (t) => {
  const { document: d, errors } = await openPage(t, "/bio/");
  await ready(d, "#posts-container");
  assert.equal(d.querySelector("h1").textContent, "Bio blog");
  assert.equal(
    d.querySelector(".reading-header .text-link").textContent,
    "← Back",
  );
  assert.equal(d.querySelector(".reading-footer"), null);
  assert.match(d.querySelector("#posts-container").textContent, /No posts yet/);
  assert.equal(
    new URL(d.querySelector('link[rel="stylesheet"]').href).pathname,
    "/site.css",
  );
  assert.equal(
    new URL(d.querySelector("script[src]").src).pathname,
    "/blog.js",
  );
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

test("shelf links keep their destination when the post list finishes loading", async (t) => {
  const { dom, document: d } = await openPage(t, "/#bookshelf", { delay: 200 });
  const shelf = d.getElementById("bookshelf");
  const reached = t.mock.fn();
  shelf.scrollIntoView = reached;
  await ready(d, "#posts-container");
  assert.equal(reached.mock.callCount(), 1);
  assert.equal(dom.window.location.hash, "#bookshelf");
});

test("the bookshelf shortcut links to locally served Goodreads covers", async (t) => {
  const { document: d } = await openPage(t);
  await ready(d, "#posts-container");
  const shelf = d.querySelector(
    d.querySelector('#main-nav a[href="#bookshelf"]').hash,
  );
  const books = [...shelf.querySelectorAll("li a")];
  assert.ok(books.length > 1);
  assert.equal(new Set(books.map((a) => a.href)).size, books.length);
  for (const link of books) {
    assert.equal(link.hostname, "www.goodreads.com");
    assert.match(link.pathname, /^\/book\/show\/\d+-/);
    const cover = link.querySelector("img");
    assert.match(cover.alt, /\S+ by \S+/);
    const local = cover.getAttribute("src");
    assert.equal(
      local,
      "assets/books/" + path.basename(link.pathname) + ".webp",
    );
    const data = await fs.readFile(path.join(root, local));
    assert.equal(data.toString("ascii", 8, 12), "WEBP");
  }
});

test("menus close on Escape and restore focus on a narrow screen", async (t) => {
  const { dom, document: d } = await openPage(t, "/", { mobile: true });
  await ready(d, "#posts-container");
  const button = d.querySelector(".menu-toggle");
  const nav = d.getElementById(button.getAttribute("aria-controls"));
  assert.ok(nav.hidden && !button.hidden);
  button.click();
  assert.equal(button.getAttribute("aria-expanded"), "true");
  assert.ok(!nav.hidden);
  nav.querySelector("a").focus();
  d.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape" }));
  assert.equal(d.activeElement, button);
  assert.ok(nav.hidden);
  assert.equal(button.getAttribute("aria-expanded"), "false");
});

test("selected writing allows title-only links, concise listings and no duplicate research card", async (t) => {
  const { document: d } = await openPage(t);
  await ready(d, "#posts-container");
  const link = d.querySelector(
    '#posts-container a[href$="post=building-sunny"]',
  );
  const { document: essay } = await openPage(t, link.pathname + link.search);
  await ready(essay, "#article-content");
  assert.equal(
    link.querySelector(".entry-description").textContent,
    "An AI assistant for elders.",
  );
  assert.equal(
    d.querySelector('a[href="fave-things-of-2026.html"] .entry-description'),
    null,
  );
  assert.equal(d.querySelectorAll('main a[href="findings.html"]').length, 1);
  assert.equal(d.querySelector(".card.now"), null);
  assert.doesNotMatch(essay.body.textContent, /\d+ min read/i);
  assert.ok(essay.querySelector('a[href="writing.html"]'));
  assert.doesNotMatch(
    essay.body.textContent,
    /\bI['’](?:m|ve|d|ll)\b|\bI \w+n['’]t\b/,
  );
});

test("a preview is plain text even if the metadata contains markup", async (t) => {
  const { document: d } = await openPage(t, "/bio/", {
    index: ["cells.md"],
    bioPost:
      "---\ntitle: Cells\npreview: <strong>Reading</strong> & writing\n---\nArticle.",
  });
  await ready(d, "#posts-container");
  const preview = d.querySelector(".entry-description");
  assert.equal(preview.textContent, "<strong>Reading</strong> & writing");
  assert.equal(preview.children.length, 0);
});

test("the three-state machine halts at 21 steps, can step back and resets to a blank tape", async (t) => {
  const { document: d, errors } = await openPage(t, "/", { dialog: true });
  await ready(d, "#posts-container");
  d.querySelector(".why").click();
  const dialog = d.querySelector("#machine");
  assert.ok(dialog.open);
  const next = dialog.querySelector("[data-action=next]");
  const back = dialog.querySelector("[data-action=back]");
  const reset = dialog.querySelector("[data-action=reset]");
  const tape = dialog.querySelector(".tape");
  const initial = tape.textContent;
  assert.match(initial, /^0+$/);
  assert.ok(back.disabled && reset.disabled);
  next.click();
  const first = tape.textContent;
  assert.equal([...first].filter((x) => x === "1").length, 1);
  next.click();
  back.click();
  assert.equal(tape.textContent, first);
  for (let i = 1; i < 21; i++) {
    assert.equal(next.disabled, false);
    next.click();
    assert.equal(tape.querySelectorAll(".head").length, 1);
  }
  assert.match(
    dialog.querySelector("output").textContent,
    /Step 21 .* Halted .* 5 ones/,
  );
  assert.ok(next.disabled);
  next.click();
  const final = tape.textContent;
  assert.match(final, /^0+111110+$/);
  back.click();
  assert.equal(next.disabled, false);
  next.click();
  assert.equal(tape.textContent, final);
  reset.click();
  assert.equal(tape.textContent, initial);
  assert.ok(back.disabled && reset.disabled);
  assert.deepEqual(errors, []);
});

test("no dead trigger appears without browser dialog support", async (t) => {
  const { document: d, errors } = await openPage(t, "/", { dialog: false });
  await ready(d, "#posts-container");
  assert.ok(d.querySelector(".why").hidden);
  assert.ok(d.querySelector('#main-nav a[href="#bookshelf"]'));
  assert.deepEqual(errors, []);
});

test("the site name refers to the maths problem across modern and archived pages", async () => {
  for (const file of [
    "index.html",
    "findings.html",
    "photo-credits.html",
    "connections.html",
    "article.html",
    "bio/index.html",
    "bio/article.html",
    "articles/zero-knowledge-proofs.html",
    "articles/article-template.html",
  ]) {
    const html = await fs.readFile(path.join(root, file), "utf8");
    const d = new JSDOM(html).window.document;
    assert.doesNotMatch(html, /beaver[- ]logo|reading-beaver/i);
    assert.equal(
      path.resolve(
        root,
        path.dirname(file),
        d.querySelector('link[rel="icon"]').getAttribute("href"),
      ),
      path.join(root, "assets/tape.svg"),
    );
  }
});

test("All writing includes both standalone pages and every Markdown post", async (t) => {
  const { document: home } = await openPage(t);
  const all = home.querySelector('#writing a[href="writing.html"]');
  assert.match(all.textContent, /All writing/);
  const { document: d, errors } = await openPage(t, all.pathname);
  await ready(d, "#posts-container");
  assert.equal(
    d.querySelector('a[href="fave-things-of-2026.html"] .entry-description'),
    null,
  );
  assert.equal(
    d.querySelector('a[href$="post=building-sunny"] .entry-description')
      .textContent,
    "An AI assistant for elders.",
  );
  const hrefs = [...d.querySelectorAll("a.entry")].map((a) =>
    a.getAttribute("href"),
  );
  const expected = (await fs.readdir(path.join(root, "posts")))
    .filter((name) => name.endsWith(".md"))
    .map((name) => "article.html?post=" + name.slice(0, -3));
  for (const name of await fs.readdir(root)) {
    if (!name.endsWith(".html")) continue;
    const html = await fs.readFile(path.join(root, name), "utf8");
    assert.doesNotMatch(html, /\d+ min read/i, name);
    if (
      name === "findings.html" ||
      (name !== "article.html" &&
        /<article\b/.test(html) &&
        !["index.html", "connections.html"].includes(name))
    ) {
      expected.push(name);
      assert.ok(html.includes('href="writing.html"'), name);
    }
  }
  assert.deepEqual([...hrefs].sort(), expected.sort());
  assert.ok(
    hrefs.indexOf("fave-things-of-2026.html") < hrefs.indexOf("findings.html"),
  );
  assert.ok(
    hrefs.indexOf("article.html?post=building-sunny") <
      hrefs.indexOf("article.html?post=software-at-the-speed-of-thought"),
  );
  assert.doesNotMatch(d.body.textContent, /\d+ min read/i);
  assert.deepEqual(errors, []);
});
test("Markdown essays use full first-person forms", async () => {
  for (const name of await fs.readdir(path.join(root, "posts"))) {
    if (!name.endsWith(".md")) continue;
    const text = await fs.readFile(path.join(root, "posts", name), "utf8");
    assert.doesNotMatch(text, /\bI['’](?:m|ve|d|ll)\b|\bI \w+n['’]t\b/, name);
  }
});

test("projects explain each name before selection and open one detail at a time", async (t) => {
  const { document: d, dom } = await openPage(t);
  await ready(d, "#posts-container");
  const buttons = [...d.querySelectorAll(".project h3 button")];
  assert.equal(buttons.length, 6);
  for (const button of buttons) {
    assert.ok(
      button.querySelector(".project-summary").textContent.trim().length > 20,
    );
    button.click();
    assert.equal(button.getAttribute("aria-expanded"), "true");
    assert.equal(d.querySelectorAll(".project-detail:not([hidden])").length, 1);
    assert.ok(!d.getElementById(button.getAttribute("aria-controls")).hidden);
  }
  buttons
    .at(-1)
    .dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Home" }));
  assert.equal(d.activeElement, buttons[0]);
  assert.equal(buttons[0].getAttribute("aria-expanded"), "true");
  for (const image of d.querySelectorAll(".project-detail img,.covers img")) {
    await fs.access(path.join(root, image.getAttribute("src")));
  }
});
test("paper covers keep the gene, title and source readable as text", async (t) => {
  const { document: d } = await openPage(t);
  const groups = [...d.querySelectorAll(".paper-group")];
  assert.equal(groups.length, 2);
  for (const g of groups) {
    assert.equal(g.querySelectorAll(".covers a").length, 5);
    for (const cover of g.querySelectorAll(".covers a")) {
      assert.ok(cover.querySelector("strong").textContent);
      assert.ok(cover.querySelector("small").textContent);
      assert.ok(cover.querySelector('img[alt=""]'));
    }
  }
});

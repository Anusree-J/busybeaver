/* ========================================
   Busy Beaver - Markdown Blog System
   ======================================== */

// Simple markdown parser (supports common markdown syntax)
function parseMarkdown(md) {
  let html = md
    // Code blocks
    .replace(
      /```(\w*)\n([\s\S]*?)```/g,
      '<pre><code class="language-$1">$2</code></pre>',
    )
    // Inline code
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    // Headers
    .replace(/^### (.*$)/gm, "<h3>$1</h3>")
    .replace(/^## (.*$)/gm, "<h2>$1</h2>")
    .replace(/^# (.*$)/gm, "<h1>$1</h1>")
    // Bold and italic
    .replace(/\*\*\*([^*]+)\*\*\*/g, "<strong><em>$1</em></strong>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    // Blockquotes
    .replace(/^> (.*$)/gm, "<blockquote>$1</blockquote>")
    // Unordered lists
    .replace(/^- (.*$)/gm, "<li>$1</li>")
    // Images (must come before links)
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1">')
    // Links
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    // Horizontal rules
    .replace(/^---$/gm, "<hr>")
    // Line breaks to paragraphs
    .replace(/\n\n/g, "</p><p>")
    // Clean up consecutive blockquotes
    .replace(/<\/blockquote>\n<blockquote>/g, "\n");

  // Wrap list items in ul
  html = html.replace(/(<li>.*<\/li>\n?)+/g, "<ul>$&</ul>");

  // Wrap in paragraph tags
  html = "<p>" + html + "</p>";

  // Clean up empty paragraphs
  html = html.replace(/<p><\/p>/g, "");
  html = html.replace(/<p>(<h[1-6]>)/g, "$1");
  html = html.replace(/(<\/h[1-6]>)<\/p>/g, "$1");
  html = html.replace(/<p>(<ul>)/g, "$1");
  html = html.replace(/(<\/ul>)<\/p>/g, "$1");
  html = html.replace(/<p>(<blockquote>)/g, "$1");
  html = html.replace(/(<\/blockquote>)<\/p>/g, "$1");
  html = html.replace(/<p>(<pre>)/g, "$1");
  html = html.replace(/(<\/pre>)<\/p>/g, "$1");
  html = html.replace(/<p>(<hr>)<\/p>/g, "$1");

  return html;
}

// Parse frontmatter from markdown
function parseFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return { metadata: {}, content };

  const frontmatter = match[1];
  const body = match[2];
  const metadata = {};

  frontmatter.split("\n").forEach((line) => {
    const colonIndex = line.indexOf(":");
    if (colonIndex > -1) {
      const key = line.slice(0, colonIndex).trim();
      let value = line.slice(colonIndex + 1).trim();

      // Handle arrays like [tag1, tag2]
      if (value.startsWith("[") && value.endsWith("]")) {
        value = value
          .slice(1, -1)
          .split(",")
          .map((v) => v.trim());
      }

      metadata[key] = value;
    }
  });

  return { metadata, content: body };
}

// Fetch the static notebook with a bounded wait and explicit HTTP failures.
async function readResource(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(new URL(url, document.baseURI), {
      cache: "no-cache",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error("Resource unavailable");
    return await response.text();
  } finally {
    clearTimeout(timeout);
  }
}

function escapeHTML(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
}

function isPostEntry(entry) {
  if (typeof entry === "string") return /^[a-z0-9-]+\.md$/.test(entry);
  return (
    typeof entry?.href === "string" &&
    /^[a-z0-9-]+\.html$/.test(entry.href) &&
    typeof entry.title === "string" &&
    typeof entry.date === "string"
  );
}

function postUrl(post) {
  return post.href || `article.html?post=${post.slug}`;
}

async function fetchAllPosts() {
  const postFiles = JSON.parse(await readResource("posts/posts.json"));
  if (!Array.isArray(postFiles) || !postFiles.every(isPostEntry)) {
    throw new Error("Invalid notebook index");
  }
  const posts = await Promise.all(
    postFiles.map(async (file) => {
      if (typeof file !== "string") return file;
      const { metadata, content } = parseFrontmatter(
        await readResource(`posts/${file}`),
      );
      return {
        slug: file.slice(0, -3),
        featured: metadata.featured === "true",
        title: metadata.title || "Untitled",
        description: metadata.description || "",
        preview: metadata.preview || metadata.description || "",
        listing:
          metadata.listing || metadata.preview || metadata.description || "",
        date: metadata.date || "Coming Soon",
        category: metadata.category || "General",
        content,
      };
    }),
  );
  return posts.sort((a, b) => new Date(b.date) - new Date(a.date));
}

function showRecovery(container, message, retry) {
  container.innerHTML = `<div class="status"><p>${message}</p><button type="button">Try again</button><a href="${location.pathname.includes("/bio/") ? "index.html#writing" : "writing.html"}">Back to all writing</a></div>`;
  container.querySelector("button").addEventListener("click", retry);
}

function renderEntry(post) {
  return `
            <a href="${postUrl(post)}" class="entry">
                <span class="entry-meta">${escapeHTML(gardenDate(post.date))}${post.label ? ` <small>${escapeHTML(post.label)}</small>` : ""}</span>
                <span class="entry-copy">
                    <span class="entry-title">${escapeHTML(post.title)}</span>
                    ${post.listing ? `<span class="entry-description">${escapeHTML(post.listing)}</span>` : ""}
                </span>
            </a>`;
}

async function loadPostsList() {
  const container = document.getElementById("posts-container");
  if (!container) return;
  container.setAttribute("aria-busy", "true");
  container.innerHTML = '<p class="status">Loading…</p>';
  try {
    const all = await fetchAllPosts();
    const posts = container.hasAttribute("data-featured")
      ? all.filter((post) => post.featured === true)
      : all;
    if (!posts.length) {
      container.innerHTML = '<p class="status">No posts yet.</p>';
      return;
    }
    // The post list can push a linked section down after the browser has
    // already scrolled to it. Leave readers who moved away undisturbed.
    const target = document.getElementById(location.hash.slice(1));
    const keepPosition =
      target &&
      container.compareDocumentPosition(target) &
        Node.DOCUMENT_POSITION_FOLLOWING &&
      Math.abs(target.getBoundingClientRect().top) < 64;
    const lead = posts.find((post) => postUrl(post) === container.dataset.lead);
    const rows = posts
      .filter((post) => post !== lead)
      .map(renderEntry)
      .join("");
    container.innerHTML = lead
      ? `<a class="research-lead entry" href="${postUrl(lead)}">
          <h2 class="entry-title">${escapeHTML(lead.title)}</h2>
          <div>
            <p class="entry-description">${escapeHTML(lead.listing)}</p>
            <strong>Read the findings <span aria-hidden="true">→</span></strong>
          </div>
          <img src="assets/microscope.webp" width="450" height="450" alt="" />
        </a><div class="other-writing">${rows}</div>`
      : rows;
    if (keepPosition) target.scrollIntoView({ behavior: "instant" });
  } catch {
    showRecovery(
      container,
      "This list didn’t load. Please try again.",
      loadPostsList,
    );
  } finally {
    container.setAttribute("aria-busy", "false");
  }
}

async function loadArticle() {
  const container = document.getElementById("article-content");
  const headerContainer = document.getElementById("article-header");
  const navEl = document.getElementById("article-nav");
  if (!container) return;
  container.setAttribute("aria-busy", "true");
  container.innerHTML = '<p class="status">Loading…</p>';
  if (headerContainer) headerContainer.innerHTML = "";
  if (navEl) navEl.innerHTML = "";
  const url = new URL(window.location.href);
  // Preserve bookmarks from before the Sunny essay was renamed.
  if (url.searchParams.get("post") === "why-im-building-sunny") {
    url.searchParams.set("post", "building-sunny");
    window.history.replaceState(window.history.state, "", url);
  }
  const slug = url.searchParams.get("post");
  try {
    const posts = await fetchAllPosts();
    const index = posts.findIndex((post) => post.slug === slug);
    if (index === -1) throw new Error("Post not found");
    const post = posts[index];
    document.title = `${post.title} · busybeaver`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && post.preview) metaDesc.content = post.preview;
    if (headerContainer) {
      headerContainer.innerHTML = `
                <p class="overline">${escapeHTML(post.category)} · ${escapeHTML(gardenDate(post.date))}</p>
                <h1 class="leaf-title">${escapeHTML(post.title)}</h1>
                ${post.description ? `<p class="leaf-subtitle">${escapeHTML(post.description)}</p>` : ""}`;
    }
    container.innerHTML = parseMarkdown(post.content);
    if (navEl) {
      const older = posts[index + 1];
      const newer = posts[index - 1];
      navEl.innerHTML = [older, newer]
        .filter(Boolean)
        .map(
          (next) => `
        <a href="${postUrl(next)}">
          <span class="overline">Read next</span>
          <span class="entry-title">${escapeHTML(next.title)} <span aria-hidden="true">→</span></span>
          ${next.preview ? `<span class="entry-description">${escapeHTML(next.preview)}</span>` : ""}
        </a>`,
        )
        .join("");
    }
  } catch {
    showRecovery(
      container,
      "This page didn’t load. Try again, or go back to the writing.",
      loadArticle,
    );
  } finally {
    container.setAttribute("aria-busy", "false");
  }
}

function gardenDate(dateStr) {
  if (!dateStr || dateStr === "Coming Soon") return "coming soon";
  const date = new Date(dateStr);
  if (isNaN(date)) return String(dateStr).toLowerCase();
  return date
    .toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    })
    .toLowerCase();
}

document.addEventListener("DOMContentLoaded", () => {
  loadPostsList();
  loadArticle();
});

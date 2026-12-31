// Goodreads supplies the Read shelf as a JavaScript widget, not a JSON feed.
// Keep its script in a sandbox with no access to the site or its storage.
// Targeting a template keeps all widget markup (including images) inert.
const widget =
  "https://www.goodreads.com/review/grid_widget/145904287?cover_size=medium&hide_link=true&hide_title=true&num_books=12&order=d&shelf=read&sort=date_updated&widget_id=1798307907";

function readBooks(data) {
  if (!Array.isArray(data) || !data.length || data.length > 12)
    throw new Error("Unexpected shelf size");
  const seen = new Set();
  const books = [];
  for (const item of data) {
    const cover = item?.cover;
    const title = item?.title;
    const match =
      typeof cover === "string" &&
      cover.match(
        /^https:\/\/i\.gr-assets\.com\/images\/S\/compressed\.photo\.goodreads\.com\/books\/\d{1,15}[a-z]\/(\d{1,15})\._SX98_\.jpg$/,
      );
    if (
      !match ||
      typeof title !== "string" ||
      !title.trim() ||
      title.length > 500
    )
      throw new Error("Invalid book details");
    const id = match[1];
    if (seen.has(id)) continue;
    seen.add(id);
    books.push({ id, title: title.trim(), cover });
  }
  return books;
}

function fetchShelf(signal) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.title = "Goodreads Read shelf";
    frame.sandbox = "allow-scripts";
    frame.referrerPolicy = "no-referrer";
    frame.srcdoc = `<!doctype html>
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' https://www.goodreads.com/review/grid_widget/145904287; base-uri 'none'">
      <template id="gr_grid_widget_1798307907"></template>
      <script src="${widget}" referrerpolicy="no-referrer"></script>
      <script>
        const grid = document.querySelector('template').content;
        const books = Array.from(grid.querySelectorAll('.gr_grid_book_container img'),
          img => ({ title: img.alt, cover: img.getAttribute('src') }));
        parent.postMessage(books, ${JSON.stringify(location.origin)});
      </script>`;
    function dispose() {
      window.removeEventListener("message", receive);
      signal.removeEventListener("abort", timeout);
      frame.remove();
    }
    function timeout() {
      dispose();
      reject(new Error("Goodreads timed out"));
    }
    function receive(event) {
      if (event.source !== frame.contentWindow || event.origin !== "null")
        return;
      dispose();
      resolve(event.data);
    }
    window.addEventListener("message", receive);
    signal.addEventListener("abort", timeout, { once: true });
    document.body.append(frame);
  });
}

async function bookElement(book) {
  const li = document.createElement("li");
  const link = document.createElement("a");
  link.className = "book";
  link.href = "https://www.goodreads.com/book/show/" + book.id;
  link.title = book.title;
  const img = new Image(98, 148);
  img.alt = book.title;
  img.referrerPolicy = "no-referrer";
  img.src = book.cover;
  await img.decode();
  link.append(img);
  li.append(link);
  return li;
}

async function loadShelf() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const books = readBooks(await fetchShelf(controller.signal));
    const covers = Promise.all(books.map(bookElement));
    return await Promise.race([
      covers,
      new Promise((_, reject) => {
        controller.signal.addEventListener(
          "abort",
          () => reject(new Error("Covers timed out")),
          { once: true },
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function refreshShelf(shelf) {
  const status = document.querySelector("#shelf-status");
  shelf.setAttribute("aria-busy", "true");
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const books = await loadShelf();
        // Keep the current link under the reader's fingers or keyboard focus.
        function showBooks() {
          if (shelf.querySelector("a:focus, a:hover")) return;
          shelf.removeEventListener("pointerleave", showBooks);
          shelf.removeEventListener("focusout", afterFocus);
          shelf.replaceChildren(...books);
          shelf.dataset.source = "goodreads";
        }
        function afterFocus() {
          queueMicrotask(showBooks);
        }
        shelf.addEventListener("pointerleave", showBooks);
        shelf.addEventListener("focusout", afterFocus);
        showBooks();
        return;
      } catch (error) {
        if (attempt) throw error;
        await new Promise((resolve) => setTimeout(resolve, 750));
      }
    }
  } catch (error) {
    status.textContent = "Saved selection · ";
    console.warn("Goodreads refresh failed", error.name);
  } finally {
    shelf.setAttribute("aria-busy", "false");
  }
}

if (typeof module !== "undefined") module.exports = { readBooks };
else if ("IntersectionObserver" in window) {
  const shelf = document.querySelector(".shelves");
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      refreshShelf(shelf);
    },
    { rootMargin: "600px 0px" },
  );
  observer.observe(shelf);
}

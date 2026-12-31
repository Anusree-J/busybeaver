const test = require("node:test");
const assert = require("node:assert/strict");
const { readBooks } = require("../bookshelf.js");

const example = {
  title: "Dolly All the Time",
  cover:
    "https://i.gr-assets.com/images/S/compressed.photo.goodreads.com/books/1757041312l/240687665._SX98_.jpg",
};
test("read entries preserve widget order, deduplicate editions and ignore supplied destinations", () => {
  const previous = {
    title: "A Man Called Ove",
    cover: example.cover.replace("240687665", "18774964"),
  };
  const current = {
    ...example,
    href: "https://example.org",
    title: "  Dolly All the Time ",
  };
  assert.deepEqual(readBooks([current, previous, example]), [
    { ...example, id: "240687665" },
    { ...previous, id: "18774964" },
  ]);
});

test("every supported row size stays in the one-row limit", () => {
  for (let size = 1; size <= 12; size++) {
    const data = Array.from({ length: size }, (_, n) => ({
      title: "Title " + n,
      cover: example.cover.replace("240687665", String(10 + n)),
    }));
    assert.deepEqual(
      readBooks(data).map((entry) => entry.id),
      data.map((_, n) => String(10 + n)),
    );
  }
});

test("empty, oversized or untrusted widget output cannot replace the saved shelf", () => {
  for (const value of [
    null,
    {},
    [],
    Array(13).fill(example),
    [null],
    [example, {}],
    [{ ...example, title: " " }],
    [{ ...example, title: "a".repeat(501) }],
    ...[
      "data:text/html,test",
      "http://example.org",
      example.cover + "?redirect=1",
      example.cover.replace("com/", "com.other.org/"),
      example.cover.replace("240687665", "../other"),
      example.cover.replace("https", "http"),
    ].map((cover) => [{ ...example, cover }]),
  ])
    assert.throws(() => readBooks(value), /Invalid book|Unexpected shelf/);
});

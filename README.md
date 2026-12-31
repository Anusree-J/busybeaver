# Busy Beaver

A static personal website hosted by GitHub Pages at https://busybeaver.life/.

The visual direction (forest and lime cards) is recorded in [DESIGN.md](DESIGN.md). Shared styles are in `site.css`.

## Local preview and checks

Use Node 24 or newer. No build is required for publication.

```sh
npm ci
npm run verify
python3 -m http.server 8000
```

Open http://localhost:8000/. The tests use jsdom as a development-only dependency to load the actual HTML, CSS and JavaScript through a local HTTP server. They cover the homepage, writing archive, articles, navigation, loading, empty results, failed responses and retry recovery. The website has no npm runtime dependencies. Fonts, artwork and fallback covers are local. The live shelf uses the Goodreads widget and its cover CDN.

## Bookshelf

Mark a book Read on Goodreads. The next time a visitor approaches the shelf, `bookshelf.js` requests up to 12 books from the public Read shelf, sorted by most recently updated. This includes entries without a finish date. Edits to older reviews can move those books forward too. The site does not write to Goodreads or the repository, and it needs no password, API key or scheduler.

The Goodreads grid script runs in a sandbox with an opaque origin. The page validates the message source, title and cover path, creates links from numeric book IDs and waits for the covers to load. Visitors’ browsers contact Goodreads and its image host when they approach the shelf. If loading fails after one retry, a saved selection stays in place with a link to Goodreads. Without JavaScript the local selection still works. To turn off refresh, remove the bookshelf.js script tag in index.html.

## Add a post

[All writing](writing.html) lists every entry in `posts/posts.json`, newest first. Set `featured: true` in a Markdown post’s frontmatter or `"featured": true` on a standalone HTML entry to include it in the homepage selection. For a standalone HTML page, add its local `href`, `title`, ISO `date` and `listing` to the index. Keep the plain links in the `noscript` blocks in sync for readers without JavaScript.

Create a Markdown file under `posts/` with the same frontmatter fields as the existing posts, then add its filename to `posts/posts.json`. Posts are sorted by date. Post filenames must contain only lowercase letters, digits and hyphens before `.md`. Only trusted repository authors should edit post Markdown; the lightweight renderer permits authored HTML.

## Bio blog

`bio/index.html` is published at https://busybeaver.life/bio/ and lists the biology posts. It reuses `blog.js`, so it works the same way as the writing archive. To publish, add a Markdown file under `bio/posts/` with the usual frontmatter (`title`, `date`, `category`), then add its filename to `bio/posts/posts.json`. Posts open at `bio/article.html?post=<slug>`. Images referenced from a bio post resolve relative to `bio/`, so keep them under `bio/posts/`.

## Deployment and rollback

Changes go through a branch and PR. Run `npm run verify` locally for formatting, syntax checks, tests and dependency audit. This repository does not use a GitHub Actions workflow for verification. The existing GitHub Pages configuration publishes the repository root from `main`. Keep `CNAME` and `.nojekyll` intact.

To prepare a rollback, branch from the latest main and run `git revert --no-edit <change-commit-sha>` (or `git revert -m 1 --no-edit <merge-commit-sha>` for a merge commit). Send the revert through the same checked PR process. This preserves history and republishes the prior files without a force push.

Forest photo attribution is in `photo-credits.html`. Existing botanical photos, legacy article URLs, and their original stylesheets remain in the repository.

## Connections puzzles

`connections.html` is the public playable archive of Anusree's published AJ puzzles, copied from the separate Connections – Friends Edition board. The shared board is the authoring source; Busy Beaver is the personal website. Only published records owned by Anusree are included. Drafts and Aishwarya's puzzles are excluded.

The archive loads current publications from `https://connections-friends-aj-ap.anusreejaykay.chatgpt.site/api/public/aj-puzzles` whenever the page opens. Publish an AJ puzzle on the shared board and it appears here automatically, newest first. The public read-only feed uses cursor pagination, excludes drafts/AP puzzles, and permits browser access from `https://busybeaver.life` without cookies or credentials. No scheduled task or GitHub write is needed for new puzzles.

`connections/puzzles.json` preserves the original AJ #1–4 snapshot as a fallback. If the live feed is unavailable, the page explicitly labels this saved collection and offers retry. Feed requests have a timeout and one bounded retry; loaded definitions are validated before rendering. Existing word/category text matches the published source exactly. Never include credentials, private drafts, or shared-board progress in the repository. Public visitors play without logging in; progress is local to their browser and validated by replaying guesses. The static site's puzzle definitions are public source, as with other browser-only games.

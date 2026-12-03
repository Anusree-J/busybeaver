# Working on busybeaver

## Git

- For this repository only: push directly to `main`. No pull request is needed.
- Run `npm run check` and `npm test` before pushing.
- If the "Site checks" workflow fails with no steps run, check its annotations. A billing lock on the GitHub account stops the job before it starts. That is not a code failure.

## Design

Follow DESIGN.md. In addition:

- The owner dislikes anything that looks like a generic AI-generated website: coloured accent bars, rounded card grids, rounded photo strips, drop-shadow tiles.
- Publications are cream sticky notes with a pressed flower photo in the corner. The owner approved this look.
- Screenshot desktop and mobile before showing a visual change.

## Bio blog

- `bio/` is published at https://busybeaver.life/bio/. Posts go in `bio/posts/` and are listed in `bio/posts/posts.json`.
- The owner's interest there is purely biological. Keep the question copy about cells, ageing and disease, not productivity or lifestyle.

# Design previews D and E

Static prototypes for a redesign of the public site. Nothing here is built or deployed.

- `d-the-front-table/`: the year's favourites dealt onto a table; reviews are papers of random size, colour and tilt.
- `e-scenes/`: opens inside the latest review's animated scene; reviews are a mosaic of scenes.
- `shared/wall.js`: the big pannable table of every book, used by the Books tab in both (`#books`, `#books/years/2025`, `#books/topics/Investing`).
- `shared/scenes.js`: one small SVG and CSS scene per review, keyed by book slug. On the real site these would become entries in `src/public/reviews/index.ts`.
- `shared/books.js`: a snapshot of the public site data (public ratings only, no private notes).

Cover images are not committed. The pages look for them at `shared/covers/<slug>.jpg`.
Review text is not written yet; grey lines mark where it goes.

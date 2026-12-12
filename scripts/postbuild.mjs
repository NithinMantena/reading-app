// GitHub Pages serves 404.html for unknown paths; copying index.html there lets
// the BrowserRouter handle deep links such as /reading-app/library/<id>.
// The main public sections also get a real index.html, so a shared link to them
// loads with a 200 status (search engines and link previews skip 404 pages).
import { copyFileSync, mkdirSync } from "node:fs";
copyFileSync("dist/index.html", "dist/404.html");
for (const dir of ["books", "reviews", "up-next", "journal", "ask", "books/chip-war/review"]) {
  mkdirSync(`dist/${dir}`, { recursive: true });
  copyFileSync("dist/index.html", `dist/${dir}/index.html`);
}

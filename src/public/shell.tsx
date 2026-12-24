// Each page as it looks before the library has arrived: header, skeleton, footer. The build puts
// this in the page's HTML (scripts/postbuild.mjs), so something is on screen while the app code is
// still downloading. React draws the same thing in its place, then the real page. No library data.
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import PublicApp from "./PublicApp";

export function shellHtml(path: string): string {
  return renderToStaticMarkup(
    <StaticRouter location={`/${path}`}>
      <PublicApp />
    </StaticRouter>,
  );
}

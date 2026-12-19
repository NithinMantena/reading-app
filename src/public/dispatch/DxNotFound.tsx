// The 404, in the letter's own voice: a newspaper's jump line to a page that was never printed,
// and a correction from the editor. Says nothing it does not know.
import { useTitle } from "../site";
import { ArrowLink, Kicker } from "./parts";
import "./dispatch-index.css";

const COPY = {
  page: {
    title: "This page was never printed.",
    text: "The link that sent you here promised more than the paper holds. It may be an old link, or the page may have moved.",
  },
  book: {
    title: "That book isn't on the shelf.",
    text: "It may have been taken down, or there may be a typo in the link.",
  },
  note: {
    title: "That note was never filed.",
    text: "It may have been unpublished, or there may be a typo in the link.",
  },
} as const;

export default function DxNotFound({ kind = "page" }: { kind?: keyof typeof COPY }) {
  return (
    <>
      {kind === "page" && <TitleOnly />}
      <div className="dx-wrap dx-lost">
        <p className="dx-lost__jump" aria-hidden="true">
          <span className="dx-lost__cont">Continued on page</span>
          <span className="dx-lost__num">404</span>
        </p>
        <div className="dx-lost__box">
          <Kicker className="dx-kicker--hi">Correction</Kicker>
          <h1 className="dx-lost__title">{COPY[kind].title}</h1>
          <p className="dx-lost__text">
            {COPY[kind].text} <i>The editor regrets the error.</i>
          </p>
          <p className="dx-ix-links">
            <ArrowLink to="/">Back to the front page</ArrowLink>
            <ArrowLink to="/books">Browse the library</ArrowLink>
          </p>
        </div>
      </div>
    </>
  );
}

function TitleOnly() {
  useTitle("Page not found");
  return null;
}

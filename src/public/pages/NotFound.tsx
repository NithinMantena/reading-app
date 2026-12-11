import { Arrow } from "../components/Bits";
import { TLink } from "../components/TLink";
import { useTitle } from "../site";

const COPY = {
  page: { title: "This page isn't on the shelf.", text: "The link may be old, or the page may have moved." },
  book: { title: "That book isn't on the shelf.", text: "It may have been taken down, or the link may be mistyped." },
  note: { title: "That journal note can't be found.", text: "It may have been unpublished, or the link may be mistyped." },
} as const;

export default function NotFound({ kind = "page" }: { kind?: keyof typeof COPY }) {
  return (
    <>
      {kind === "page" && <TitleOnly />}
      <div className="nn-wrap nn-state nn-lost">
        <p className="nn-lost__num" aria-hidden="true">
          404
        </p>
        <h1 className="nn-state__title">{COPY[kind].title}</h1>
        <p className="nn-state__text">{COPY[kind].text}</p>
        <p className="nn-lost__links">
          <TLink to="/" className="nn-btn">
            Back to the front page
          </TLink>
          <TLink to="/books" className="nn-more">
            Browse the shelf
            <Arrow />
          </TLink>
        </p>
      </div>
    </>
  );
}

function TitleOnly() {
  useTitle("Page not found");
  return null;
}

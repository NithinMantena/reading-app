import { Fragment, type ReactNode } from "react";

// AI answers arrive as plain text that sometimes uses light Markdown: "- " bullets, "1. " steps
// and **bold**. Render those as real lists and emphasis; everything stays text (React escapes it).

const BULLET = /^\s*[-*•]\s+/;
const NUMBER = /^\s*\d+[.)]\s+/;

function inline(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return parts.map((p, i) => (p.startsWith("**") && p.endsWith("**") && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>));
}

type Block = { kind: "p"; text: string } | { kind: "ul" | "ol"; items: string[] };

export function answerBlocks(text: string | null | undefined): Block[] {
  if (!text) return [];
  const blocks: Block[] = [];
  for (const chunk of text.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    let para: string[] = [];
    let list: { kind: "ul" | "ol"; items: string[] } | null = null;
    const flushPara = () => {
      if (para.length) blocks.push({ kind: "p", text: para.join(" ").trim() });
      para = [];
    };
    const flushList = () => {
      if (list && list.items.length) blocks.push(list);
      list = null;
    };
    for (const raw of chunk.split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      const kind = BULLET.test(line) ? "ul" : NUMBER.test(line) ? "ol" : null;
      if (kind) {
        flushPara();
        if (!list || list.kind !== kind) {
          flushList();
          list = { kind, items: [] };
        }
        list.items.push(line.replace(kind === "ul" ? BULLET : NUMBER, ""));
      } else if (list && /^\s{2,}/.test(raw)) {
        // An indented continuation of the last item.
        list.items[list.items.length - 1] += ` ${line}`;
      } else {
        flushList();
        para.push(line);
      }
    }
    flushPara();
    flushList();
  }
  return blocks;
}

export function AnswerText({ text }: { text: string | null | undefined }) {
  return (
    <>
      {answerBlocks(text).map((b, i) =>
        b.kind === "p" ? (
          <p key={i}>{inline(b.text)}</p>
        ) : b.kind === "ul" ? (
          <ul key={i}>
            {b.items.map((it, j) => (
              <li key={j}>{inline(it)}</li>
            ))}
          </ul>
        ) : (
          <ol key={i}>
            {b.items.map((it, j) => (
              <li key={j}>{inline(it)}</li>
            ))}
          </ol>
        ),
      )}
    </>
  );
}

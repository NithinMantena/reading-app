import { describe, expect, it } from "vitest";
import { SCENES } from "../src/public/scenes/art";
import { GROUNDS } from "../src/public/scenes/grounds";

describe("book scenes", () => {
  it("lists every drawing's ground, in the same colour, and nothing else", () => {
    expect(Object.fromEntries(Object.entries(SCENES).map(([slug, scene]) => [slug, scene.bg]))).toEqual(GROUNDS);
  });

  it("covers the 73 books finished or being read when they were drawn", () => {
    expect(Object.keys(SCENES)).toHaveLength(73);
  });

  it("leaves Focus to its film", () => {
    expect(SCENES).not.toHaveProperty("focus");
  });

  it.each(Object.entries(SCENES))("%s is a sound drawing that moves", (_slug, { art }) => {
    expect(art).not.toMatch(/undefined|NaN/);
    const open: string[] = [];
    let moving = 0;
    for (const [, close, tag, attrs, self] of art.matchAll(/<(\/?)([a-z]+)((?:\s+[\w-]+="[^"]*")*)\s*(\/?)>/gi)) {
      if (close) expect(open.pop()).toBe(tag);
      else if (!self) open.push(tag);
      const cls = /\sclass="(a-[a-z]+)/.exec(attrs)?.[1];
      if (!cls) continue;
      moving += 1;
      // The stylesheet's transform would replace the attribute, and throw the piece out of place.
      if (!/a-(pulse|dash|draw)/.test(cls)) expect(attrs).not.toMatch(/\stransform="/);
    }
    expect(open).toEqual([]);
    expect(art.replace(/<[^<>]*>/g, "")).not.toMatch(/[<>]/);
    expect(moving).toBeGreaterThan(0);
  });
});

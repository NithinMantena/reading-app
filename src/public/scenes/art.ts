// Every book's drawing: one small animated scene each, SVG and CSS only, on an 800 by 600 stage.
// The motion classes (a-spin, a-swing and so on) and their keyframes are in styles/scenes.css. At
// rest (reduced motion, or off screen before it has run) each one is a finished picture.
//
// This file and what it imports is loaded on demand by components/Scene.tsx, so the drawings never
// hold up a page. To add a book: draw it in one of the files under art/, keeping the subject in the
// middle 470 of the 800 (a tall page crops the sides), and add its slug and ground to grounds.ts.
import { BUSINESS } from "./art/business";
import { FAVORITES } from "./art/favorites";
import { IDEAS } from "./art/ideas";
import { PREVIEWED } from "./art/previewed";
import type { SceneArt } from "./kit";

export const SCENES: Record<string, SceneArt> = { ...FAVORITES, ...PREVIEWED, ...BUSINESS, ...IDEAS };

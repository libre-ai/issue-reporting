import { expect, test } from "bun:test";
import { displayRectangle, dragRectangle } from "./selection";

const natural = { width: 1000, height: 500 };

test("a drag over a scaled preview selects source pixels", () => {
  expect(
    dragRectangle({ x: 50, y: 25 }, { x: 100, y: 50 }, { width: 500, height: 250 }, natural),
  ).toEqual({ x: 100, y: 50, width: 100, height: 50 });
});

test("the drag direction does not matter and the zone rounds outward", () => {
  expect(
    dragRectangle({ x: 101, y: 51 }, { x: 50.4, y: 25.4 }, { width: 300, height: 150 }, natural),
  ).toEqual({ x: 168, y: 84, width: 169, height: 86 });
});

test("letterbox borders are not pixels and a drag beyond the image is clamped", () => {
  expect(
    dragRectangle({ x: -10, y: 0 }, { x: 900, y: 900 }, { width: 500, height: 450 }, natural),
  ).toEqual({ x: 0, y: 0, width: 1000, height: 500 });
});

test("a click or an empty preview selects nothing", () => {
  const box = { width: 500, height: 250 };
  expect(dragRectangle({ x: 50, y: 50 }, { x: 51, y: 51 }, box, natural)).toBeNull();
  expect(dragRectangle({ x: 0, y: 0 }, { x: 9, y: 9 }, box, { width: 0, height: 0 })).toBeNull();
});

test("a source rectangle is drawn back over the same preview pixels", () => {
  expect(
    displayRectangle(
      { x: 100, y: 50, width: 100, height: 50 },
      { width: 500, height: 450 },
      natural,
    ),
  ).toEqual({ x: 50, y: 125, width: 50, height: 25 });
});

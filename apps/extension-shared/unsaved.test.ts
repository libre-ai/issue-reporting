import { expect, test } from "bun:test";
import { UnsavedWork } from "./unsaved";

test("nothing to lose before any capture or input", () => {
  expect(new UnsavedWork().pending).toBe(false);
});

test("a change is pending until the screen holding it is saved", () => {
  const work = new UnsavedWork();
  work.changed();
  expect(work.pending).toBe(true);
  work.saved(work.version);
  expect(work.pending).toBe(false);
});

test("a change made while a save runs stays pending", () => {
  const work = new UnsavedWork();
  work.changed();
  const saving = work.version;
  work.changed();
  work.saved(saving);
  expect(work.pending).toBe(true);
});

test("an erased or resumed screen has nothing to lose", () => {
  const work = new UnsavedWork();
  work.changed();
  work.reset();
  expect(work.pending).toBe(false);
});

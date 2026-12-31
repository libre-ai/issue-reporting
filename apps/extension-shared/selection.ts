import type { Rectangle } from "../../packages/capture-core/pixels.ts";

interface Point {
  x: number;
  y: number;
}
interface Size {
  width: number;
  height: number;
}

/** Placement of source pixels inside an `object-fit: contain` preview box. */
function contain(box: Size, natural: Size) {
  const scale = Math.min(box.width / natural.width, box.height / natural.height);
  return {
    scale,
    left: (box.width - natural.width * scale) / 2,
    top: (box.height - natural.height * scale) / 2,
  };
}

/** Source rectangle covered by a drag, rounded outward so that a mask never falls short. */
export function dragRectangle(
  start: Point,
  end: Point,
  box: Size,
  natural: Size,
): Rectangle | null {
  if (Math.abs(end.x - start.x) < 3 || Math.abs(end.y - start.y) < 3) return null;
  const { scale, left, top } = contain(box, natural);
  if (!(scale > 0) || !Number.isFinite(scale)) return null;
  const source = (value: number, offset: number, limit: number) =>
    Math.min(limit, Math.max(0, (value - offset) / scale));
  const xs = [start.x, end.x].map((value) => source(value, left, natural.width));
  const ys = [start.y, end.y].map((value) => source(value, top, natural.height));
  const x = Math.floor(Math.min(...xs));
  const y = Math.floor(Math.min(...ys));
  const width = Math.ceil(Math.max(...xs)) - x;
  const height = Math.ceil(Math.max(...ys)) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

export function displayRectangle(rectangle: Rectangle, box: Size, natural: Size): Rectangle {
  const { scale, left, top } = contain(box, natural);
  return {
    x: left + rectangle.x * scale,
    y: top + rectangle.y * scale,
    width: rectangle.width * scale,
    height: rectangle.height * scale,
  };
}

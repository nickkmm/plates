export type Point = { x: number; y: number };

/** A stroke's points in CSS px, with the pad size it was drawn at. */
export type Stroke = { points: Point[]; width: number; height: number };

export const LINE_WIDTH = 2.5;

// One scale on both axes, so a stroke drawn on a wider or taller pad is never
// distorted and stays inside the new one.
export function fitScale(stroke: Stroke, width: number, height: number): number {
  if (stroke.width === 0 || stroke.height === 0) return 1;
  return Math.min(width / stroke.width, height / stroke.height);
}

// Quadratic curves through the midpoints of each segment, with round caps
// and joins; a single point (a tap) is a dot.
export function paintStrokes(
  context: CanvasRenderingContext2D,
  strokes: Stroke[],
  width: number,
  height: number,
  ink: string,
) {
  context.strokeStyle = ink;
  context.fillStyle = ink;
  context.lineWidth = LINE_WIDTH;
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const stroke of strokes) {
    const scale = fitScale(stroke, width, height);
    const points = stroke.points.map(({ x, y }) => ({ x: x * scale, y: y * scale }));
    context.beginPath();
    if (points.length === 1) {
      context.arc(points[0].x, points[0].y, LINE_WIDTH / 2, 0, 2 * Math.PI);
      context.fill();
      continue;
    }
    context.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length - 1; i++) {
      const next = points[i + 1];
      context.quadraticCurveTo(points[i].x, points[i].y, (points[i].x + next.x) / 2, (points[i].y + next.y) / 2);
    }
    const last = points[points.length - 1];
    context.lineTo(last.x, last.y);
    context.stroke();
  }
}

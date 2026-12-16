/**
 * The y axis of a chart of whole numbers: round ticks (steps of 1, 2 or 5 and
 * their tens, at most four of them) from 0 up to the first that fits `max`.
 * All zeros give [0], an axis with no scale.
 */
export function axisTicks(max: number): number[] {
  if (max <= 0) return [0];
  let step = 1;
  for (let power = 1; step * 4 < max; power *= 10) {
    step = [1, 2, 5, 10].map((factor) => factor * power).find((size) => size * 4 >= max) ?? step;
  }
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, index) => index * step);
}

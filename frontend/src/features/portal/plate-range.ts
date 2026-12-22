import { normalizePlate } from "@/lib/format";
import type { PlateType } from "@/lib/plate-values";

const PARTS = /^([A-Z]*)(\d+)([A-Z]*)$/;
const MOTO_NUMBERS_PER_SERIES = 99;
const TWO_PLATE_TYPES: readonly string[] = ["CARRO PARTICULAR", "CARRO PÚBLICO"] satisfies PlateType[];

export type RangeCount = { count: number } | { problem: "incomplete" | "reversed" | "series" };

export function takesTwoPlates(plateType: string): boolean {
  return TWO_PLATE_TYPES.includes(plateType);
}

function seriesIndex(letters: string): number {
  return [...letters].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 65, 0);
}

export function countRange(plateType: string, first: string, last: string): RangeCount {
  const [, firstSeries, firstNumber, firstEnding] = PARTS.exec(normalizePlate(first)) ?? [];
  const [, lastSeries, lastNumber, lastEnding] = PARTS.exec(normalizePlate(last)) ?? [];
  if (
    !plateType ||
    firstSeries === undefined ||
    lastSeries === undefined ||
    firstSeries.length !== lastSeries.length ||
    firstNumber.length !== lastNumber.length ||
    firstEnding.length !== lastEnding.length
  ) {
    return { problem: "incomplete" };
  }
  if (firstEnding !== lastEnding) return { problem: "series" };
  const numbersPerSeries = plateType === "MOTO PARTICULAR" ? MOTO_NUMBERS_PER_SERIES : 10 ** firstNumber.length;
  const series = seriesIndex(lastSeries) - seriesIndex(firstSeries);
  const count = series * numbersPerSeries + Number(lastNumber) - Number(firstNumber) + 1;
  return count < 1 ? { problem: "reversed" } : { count };
}

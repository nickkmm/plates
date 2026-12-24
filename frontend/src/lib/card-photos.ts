export const CARD_SIDES = ["front", "back"] as const;
export type CardSide = (typeof CARD_SIDES)[number];
export type CardPhotos = Readonly<Record<CardSide, string | null>>;

export const CARD_SIDE_NAMES: Readonly<Record<CardSide, string>> = { front: "frente", back: "respaldo" };

export function countCardPhotos(photos: CardPhotos): number {
  return CARD_SIDES.filter((side) => photos[side]).length;
}

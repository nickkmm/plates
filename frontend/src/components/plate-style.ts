// The plate color comes from the stored plate_type, in one place
// (docs/FRONTEND.md, "Rules" 9). Matching ignores case and accents, in this
// order: REMOLQUE, then PÚBLICO, then PARTICULAR or ORNAMENTAL.

export type PlateKind = "particular" | "public" | "trailer" | "unknown";

export interface PlateStyle {
  kind: PlateKind;
  background: string;
  text: string;
  border: string;
}

const STYLES: Record<PlateKind, PlateStyle> = {
  trailer: {
    kind: "trailer",
    background: "bg-plate-trailer",
    text: "text-plate-trailer-foreground",
    border: "border-plate-trailer-border",
  },
  public: {
    kind: "public",
    background: "bg-plate-public",
    text: "text-plate-ink",
    border: "border-plate-ink",
  },
  particular: {
    kind: "particular",
    background: "bg-plate-particular",
    text: "text-plate-ink",
    border: "border-plate-ink",
  },
  // Not a real plate class: neutral, themeable, readable in both themes.
  unknown: {
    kind: "unknown",
    background: "bg-muted",
    text: "text-foreground",
    border: "border-muted-foreground",
  },
};

export function plateStyle(type: string): PlateStyle {
  const key = type
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
  if (key.includes("REMOLQUE")) return STYLES.trailer;
  if (key.includes("PUBLICO")) return STYLES.public;
  if (key.includes("PARTICULAR") || key.includes("ORNAMENTAL")) return STYLES.particular;
  return STYLES.unknown;
}

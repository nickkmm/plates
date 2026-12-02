import { describe, expect, it } from "vitest";
import { plateStyle } from "@/components/plate-style";

describe("plateStyle", () => {
  it.each([
    ["MOTO PARTICULAR", "particular"],
    ["CARRO PARTICULAR", "particular"],
    ["CARRO PÚBLICO", "public"],
    ["MOTO CARRO PARTICULAR", "particular"],
    ["MOTO CARRO PÚBLICO", "public"],
    ["REMOLQUE", "trailer"],
    ["ORNAMENTAL", "particular"],
  ])("gives %s the %s kind", (type, kind) => {
    expect(plateStyle(type).kind).toBe(kind);
  });

  it("ignores case and accents", () => {
    expect(plateStyle("carro publico").kind).toBe("public");
    expect(plateStyle("Moto Particular").kind).toBe("particular");
    expect(plateStyle("remolque").kind).toBe("trailer");
  });

  it("falls back to unknown for any other type, empty included", () => {
    expect(plateStyle("BICICLETA").kind).toBe("unknown");
    expect(plateStyle("").kind).toBe("unknown");
  });

  it("returns the token classes and a stable result", () => {
    expect(plateStyle("REMOLQUE")).toEqual({
      kind: "trailer",
      background: "bg-plate-trailer",
      text: "text-plate-trailer-foreground",
      border: "border-plate-trailer-border",
    });
    expect(plateStyle("CARRO PÚBLICO").background).toBe("bg-plate-public");
    expect(plateStyle("CARRO PARTICULAR").background).toBe("bg-plate-particular");
    expect(plateStyle("CARRO PARTICULAR")).toBe(plateStyle("MOTO PARTICULAR"));
  });
});

import { describe, expect, it } from "vitest";
import {
  PORTAL_DOCUMENT_MESSAGE,
  PORTAL_TYPE_MESSAGE,
  PORTAL_TYPES,
  placePortalUserError,
  portalIneligibility,
  portalUserCount,
  portalUserSchema,
} from "@/features/customers";
import { ApiError } from "@/lib/api/errors";

const ELIGIBLE = { type: "GESTOR", document_type: "NIT", document_number: "900123456" };

describe("portalIneligibility", () => {
  it("has the types and messages of app/customers/service.py", () => {
    expect(PORTAL_TYPES).toEqual(["GESTOR", "EMPRESA", "TRÁNSITO"]);
    expect(PORTAL_TYPE_MESSAGE).toBe(
      "Solo los clientes de tipo GESTOR, EMPRESA o TRÁNSITO pueden tener acceso al portal. Cambia el tipo del cliente si corresponde.",
    );
    expect(PORTAL_DOCUMENT_MESSAGE).toBe("Este cliente necesita tipo y número de documento antes de tener acceso al portal.");
  });

  it.each(["GESTOR", "EMPRESA", "TRÁNSITO"])("lets a %s with a document have portal users", (type) => {
    expect(portalIneligibility({ ...ELIGIBLE, type })).toBeNull();
  });

  it.each(["CLIENTE", null])("refuses the type %s", (type) => {
    expect(portalIneligibility({ ...ELIGIBLE, type })).toEqual({ field: "type", message: PORTAL_TYPE_MESSAGE });
  });

  it("refuses a missing document type", () => {
    expect(portalIneligibility({ ...ELIGIBLE, document_type: null })).toEqual({
      field: "document_type",
      message: PORTAL_DOCUMENT_MESSAGE,
    });
  });

  it("refuses a missing or blank document number", () => {
    for (const document_number of [null, ""]) {
      expect(portalIneligibility({ ...ELIGIBLE, document_number })?.message).toBe(PORTAL_DOCUMENT_MESSAGE);
    }
  });

  it("gives the type reason first when both fail", () => {
    expect(portalIneligibility({ type: "CLIENTE", document_type: null, document_number: null })?.field).toBe("type");
  });
});

describe("portal user form", () => {
  it("uses the users screen's rules", () => {
    const result = portalUserSchema.safeParse({ username: "a b", temporary_password: "123456789" });
    expect(result.success ? [] : result.error.issues.map((issue) => issue.message)).toEqual([
      "El usuario debe tener entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo.",
      "La contraseña debe tener al menos 10 caracteres.",
    ]);
    expect(portalUserSchema.parse({ username: " gestor.ana ", temporary_password: "1234567890" }).username).toBe("gestor.ana");
  });

  it("places username_exists under Usuario and anything else in the banner", () => {
    expect(placePortalUserError(new ApiError(409, "username_exists", "Ese usuario ya existe."))).toEqual({
      fields: { username: "Ese usuario ya existe." },
      banner: null,
    });
    expect(placePortalUserError(new ApiError(409, "customer_not_eligible", PORTAL_DOCUMENT_MESSAGE))).toEqual({
      fields: {},
      banner: PORTAL_DOCUMENT_MESSAGE,
    });
    const invalid = new ApiError(400, "invalid_fields", "Revisa.", { temporary_password: "Muy corta." });
    expect(placePortalUserError(invalid)).toEqual({ fields: { temporary_password: "Muy corta." }, banner: null });
  });

  it("counts with a real plural", () => {
    expect([1, 3].map(portalUserCount)).toEqual(["1 usuario", "3 usuarios"]);
  });
});

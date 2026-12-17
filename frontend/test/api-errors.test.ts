import { describe, expect, it } from "vitest";
import {
  ApiError,
  apiErrorFromBody,
  apiErrorFromResponse,
  networkError,
  unwrap,
} from "@/lib/api/errors";

describe("ApiError mapping", () => {
  it("uses the API's status, code and Spanish message", async () => {
    const response = new Response(
      JSON.stringify({ error: { code: "forbidden", message: "No tienes permiso para esto." } }),
      { status: 403, headers: { "Content-Type": "application/json" } },
    );

    const error = await apiErrorFromResponse(response);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 403,
      code: "forbidden",
      message: "No tienes permiso para esto.",
    });
  });

  it("keeps the fields of an invalid_fields error", () => {
    const error = apiErrorFromBody(400, {
      error: { code: "invalid_fields", message: "Revisa los campos marcados.", fields: { type: "Elige un tipo de la lista." } },
    });

    expect(error).toMatchObject({ status: 400, code: "invalid_fields", fields: { type: "Elige un tipo de la lista." } });
    expect(apiErrorFromBody(404, { error: { code: "not_found", message: "No existe." } }).fields).toBeUndefined();
  });

  it("keeps the current_status of a status conflict", () => {
    const error = apiErrorFromBody(409, {
      error: { code: "status_changed", message: "El pedido cambió de estado.", current_status: "delivered" },
    });

    expect(error).toMatchObject({ status: 409, code: "status_changed", currentStatus: "delivered" });
    expect(apiErrorFromBody(409, { error: { code: "conflict", message: "Ya existe." } }).currentStatus).toBeUndefined();
    expect(apiErrorFromBody(409, { error: { code: "conflict", message: "Ya existe.", current_status: 3 } }).currentStatus).toBeUndefined();
  });

  it("keeps what else a conflict says in details", () => {
    const orders = [{ id: 41, order_number: "4127" }];
    const error = apiErrorFromBody(409, { error: { code: "order_number_exists", message: "Ya existe.", orders } });

    expect(error.details).toEqual({ orders });
    expect(apiErrorFromBody(409, { error: { code: "conflict", message: "Ya existe.", fields: {} } }).details).toBeUndefined();
  });

  it.each([
    ["an HTML body", "<html><body>502 Bad Gateway</body></html>"],
    ["an empty body", ""],
    ["unexpected JSON", JSON.stringify({ detail: "Traceback ..." })],
  ])("maps %s to unexpected_response", async (_label, body) => {
    const error = await apiErrorFromResponse(new Response(body, { status: 502 }));

    expect(error).toMatchObject({
      status: 502,
      code: "unexpected_response",
      message: "Algo salió mal. Intenta de nuevo en unos minutos.",
    });
  });

  it("maps a network failure to status 0 and the connection message", () => {
    expect(networkError()).toMatchObject({
      status: 0,
      code: "network_error",
      message: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.",
    });
  });

  it("unwraps data or throws the ApiError", () => {
    const ok = new Response(null, { status: 200 });
    expect(unwrap({ data: { id: 1 }, response: ok })).toEqual({ id: 1 });

    const failed = new Response(null, { status: 409 });
    const body = { error: { code: "conflict", message: "Ya existe." } };
    expect(() => unwrap({ error: body, response: failed })).toThrow(
      expect.objectContaining({ status: 409, code: "conflict", message: "Ya existe." }),
    );
    expect(apiErrorFromBody(500, "boom").code).toBe("unexpected_response");
  });
});

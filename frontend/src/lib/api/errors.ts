// Every /api error answers {"error": {"code", "message"}} (app/shared/api.py):
// an English code for the program and a Spanish message for the user.
export const UNEXPECTED_MESSAGE = "Algo salió mal. Intenta de nuevo en unos minutos.";
export const NETWORK_MESSAGE =
  "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  override readonly message: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.message = message;
  }
}

function isErrorBody(body: unknown): body is { error: { code: string; message: string } } {
  if (typeof body !== "object" || body === null || !("error" in body)) return false;
  const detail = body.error;
  return (
    typeof detail === "object" &&
    detail !== null &&
    "code" in detail &&
    "message" in detail &&
    typeof detail.code === "string" &&
    typeof detail.message === "string"
  );
}

// Any other body (HTML from a proxy, empty, unexpected JSON) gets the generic
// message: the raw body never reaches the user.
export function apiErrorFromBody(status: number, body: unknown): ApiError {
  if (isErrorBody(body)) return new ApiError(status, body.error.code, body.error.message);
  return new ApiError(status, "unexpected_response", UNEXPECTED_MESSAGE);
}

export async function apiErrorFromResponse(response: Response): Promise<ApiError> {
  const text = await response.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // Not JSON: apiErrorFromBody gives the generic message.
  }
  return apiErrorFromBody(response.status, body);
}

// The request never got an answer (offline, DNS, server down).
export function networkError(): ApiError {
  return new ApiError(0, "network_error", NETWORK_MESSAGE);
}

// Turns an openapi-fetch result into its data, or throws the ApiError, so a
// TanStack Query queryFn can just return unwrap(await api.GET(...)).
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (!result.response.ok) throw apiErrorFromBody(result.response.status, result.error);
  return result.data as T;
}

// openapi-fetch onError middleware: a failed fetch becomes the network
// ApiError instead of a raw TypeError. An abort is passed through as is.
export function toNetworkError({ error }: { error: unknown }): Error | undefined {
  if (error instanceof DOMException && error.name === "AbortError") return undefined;
  return networkError();
}

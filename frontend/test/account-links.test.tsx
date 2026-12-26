import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LinkPasswordScreen, PasswordResetScreen } from "@/features/account";
import { loginRedirectPath } from "@/lib/api/login-redirect";

let requests: { path: string; body: unknown }[];

function answerWith(answer: () => Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      requests.push({ path: new URL(request.url).pathname, body: await request.clone().json() });
      return answer();
    }),
  );
}

const noContent = () => new Response(null, { status: 204 });

function refusal(status: number, code: string, message: string) {
  return () =>
    new Response(JSON.stringify({ error: { code, message } }), { status, headers: { "Content-Type": "application/json" } });
}

function show(page: ReactNode) {
  render(<QueryClientProvider client={new QueryClient()}>{page}</QueryClientProvider>);
}

function openLink(hash: string) {
  window.history.pushState({}, "", `/set-password${hash}`);
  show(<LinkPasswordScreen />);
}

function savePassword(password: string, confirmation = password) {
  fireEvent.change(screen.getByLabelText("Nueva contraseña"), { target: { value: password } });
  fireEvent.change(screen.getByLabelText("Repite la nueva contraseña"), { target: { value: confirmation } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar contraseña" }));
}

function askFor(email: string) {
  show(<PasswordResetScreen />);
  fireEvent.change(screen.getByLabelText("Correo"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar enlace" }));
}

beforeEach(() => {
  requests = [];
  answerWith(noContent);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

describe("/set-password", () => {
  it("sends the token of the link and then offers the login", async () => {
    openLink("#enlace");
    savePassword("mi-clave-nueva");
    expect(await screen.findByRole("heading", { name: "Tu contraseña quedó guardada" })).toHaveFocus();
    expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute("href", "/login");
    expect(requests).toEqual([{ path: "/api/auth/password", body: { token: "enlace", new_password: "mi-clave-nueva" } }]);
  });

  it("checks the length and the match before sending", async () => {
    openLink("#enlace");
    savePassword("corta");
    expect(await screen.findByText("La contraseña debe tener al menos 10 caracteres.")).toBeInTheDocument();
    savePassword("mi-clave-nueva", "otra-clave-nueva");
    expect(await screen.findByText("Las contraseñas no coinciden.")).toBeInTheDocument();
    expect(requests).toEqual([]);
  });

  it("explains a link that no longer works", async () => {
    answerWith(refusal(400, "invalid_link", "Este enlace ya no sirve."));
    openLink("#enlace");
    savePassword("mi-clave-nueva");
    expect(await screen.findByRole("heading", { name: "Este enlace ya no sirve" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pedir un enlace nuevo" })).toHaveAttribute("href", "/password-reset");
  });

  it("explains a link without its token", () => {
    openLink("");
    expect(screen.getByRole("heading", { name: "Al enlace le falta una parte" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Nueva contraseña")).not.toBeInTheDocument();
  });
});

describe("/password-reset", () => {
  it("never says whether the email has an account", async () => {
    askFor(" ana@empresa.com ");
    expect(await screen.findByRole("heading", { name: "Revisa tu correo" })).toBeInTheDocument();
    expect(screen.getByText(/^Si ana@empresa.com tiene acceso al portal/)).toBeInTheDocument();
    expect(requests).toEqual([{ path: "/api/auth/password-reset", body: { email: "ana@empresa.com" } }]);
  });

  it("asks for a valid email before sending", async () => {
    askFor("ana");
    expect(await screen.findByText("Escribe un correo válido, como nombre@empresa.com.")).toBeInTheDocument();
    expect(requests).toEqual([]);
  });

  it("explains the proxy's 429, which is not JSON", async () => {
    answerWith(() => new Response("<html>429</html>", { status: 429 }));
    askFor("ana@empresa.com");
    expect(await screen.findByRole("alert")).toHaveTextContent("Espera un minuto e inténtalo de nuevo.");
  });
});

it("keeps a visitor without a session on both pages", () => {
  expect(loginRedirectPath("/set-password", "")).toBeNull();
  expect(loginRedirectPath("/password-reset", "")).toBeNull();
});

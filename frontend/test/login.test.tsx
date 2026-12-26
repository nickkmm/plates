import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginScreen } from "@/features/auth";
import { NETWORK_MESSAGE } from "@/lib/api/errors";
import { SessionProvider } from "@/lib/auth";

type Handler = (request: Request) => Promise<Response> | Response;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const UNAUTHENTICATED = json(401, { error: { code: "not_authenticated", message: "Inicia sesión." } });
const SIGNED_IN = { user: { id: 1, username: "ana", roles: ["admin"] }, permissions: [] };

let loginRequests: Request[];
let assign: ReturnType<typeof vi.fn>;
let replace: ReturnType<typeof vi.fn>;

// /api/auth/me answers `me` (anonymous by default), the refresh fails, and
// /api/auth/login answers `login`.
function mockApi({ login, me }: { login?: Handler; me?: Handler }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const path = new URL(request.url).pathname;
      if (path === "/api/auth/me") return me ? me(request) : UNAUTHENTICATED.clone();
      if (path === "/api/auth/refresh") return UNAUTHENTICATED.clone();
      if (path === "/api/auth/login") {
        loginRequests.push(request.clone());
        return login ? login(request) : json(200, SIGNED_IN);
      }
      throw new Error(`unexpected request to ${path}`);
    }),
  );
}

function renderLogin(search = "") {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SessionProvider>
        <NuqsTestingAdapter searchParams={search}>
          <LoginScreen />
        </NuqsTestingAdapter>
      </SessionProvider>
    </QueryClientProvider>,
  );
}

function fill(username: string, password: string) {
  fireEvent.change(screen.getByLabelText("Usuario o correo"), { target: { value: username } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: password } });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: /Entrar|Iniciando sesión/ }));
}

beforeEach(() => {
  loginRequests = [];
  assign = vi.fn();
  replace = vi.fn();
  // On /login the refresh middleware never redirects (no loop).
  window.history.pushState({}, "", "/login");
  vi.stubGlobal("location", { ...window.location, pathname: "/login", search: "", assign, replace });
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

describe("login screen", () => {
  it("shows the brand panel, the fields and focuses Usuario", () => {
    mockApi({});
    renderLogin();

    expect(screen.getByRole("img", { name: "INGSE" })).toBeInTheDocument();
    expect(screen.getByText("Una buena señal para ti")).toBeInTheDocument();
    expect(screen.getByLabelText("Usuario o correo")).toHaveFocus();
    expect(screen.getByLabelText("Contraseña")).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled();
  });

  it("shows the footer line, the subtitle and the password link", () => {
    mockApi({});
    renderLogin();

    expect(screen.getByRole("heading", { name: "Iniciar sesión" })).toBeInTheDocument();
    expect(screen.getByText("Ingresa con tu cuenta de INGSE.")).toBeInTheDocument();
    expect(screen.getByText("Señalización vial en Palmira desde 1987.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "¿Olvidaste tu contraseña?" })).toHaveAttribute("href", "/password-reset");
  });

  it("shows and hides the password with the toggle", () => {
    mockApi({});
    renderLogin();

    const password = screen.getByLabelText("Contraseña");
    const toggle = screen.getByRole("button", { name: "Mostrar contraseña" });
    expect(toggle).toHaveAttribute("type", "button");
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(toggle);
    expect(password).toHaveAttribute("type", "text");
    const hide = screen.getByRole("button", { name: "Ocultar contraseña" });
    expect(hide).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(hide);
    expect(password).toHaveAttribute("type", "password");
    expect(loginRequests).toHaveLength(0);
  });

  it("draws a single reveal toggle after typing a password", () => {
    mockApi({});
    renderLogin();

    fill("ana", "clave");
    const form = screen.getByRole("button", { name: "Entrar" }).closest("form")!;
    const toggles = () => within(form).getAllByRole("button", { name: /^(Mostrar|Ocultar) contraseña$/ });
    const names = () => within(form).getAllByRole("button").map((button) => button.getAttribute("aria-label") ?? button.textContent);

    expect(toggles()).toHaveLength(1);
    expect(names()).toEqual(["Mostrar contraseña", "Entrar"]);

    fireEvent.click(toggles()[0]);
    expect(toggles()).toHaveLength(1);
    expect(names()).toEqual(["Ocultar contraseña", "Entrar"]);
  });

  it("shows both field errors on an empty submit and sends no request", async () => {
    mockApi({});
    renderLogin();

    submit();

    const username = screen.getByLabelText("Usuario o correo");
    const password = screen.getByLabelText("Contraseña");
    expect(await screen.findByText("Escribe tu usuario o tu correo.")).toBeInTheDocument();
    expect(screen.getByText("Escribe tu contraseña.")).toBeInTheDocument();
    expect(username).toHaveAttribute("aria-invalid", "true");
    expect(username).toHaveAccessibleDescription("Escribe tu usuario o tu correo.");
    expect(password).toHaveAccessibleDescription("Escribe tu contraseña.");
    expect(loginRequests).toHaveLength(0);
  });

  it("validates a field on blur and clears the error on the next keystroke", async () => {
    mockApi({});
    renderLogin();

    const username = screen.getByLabelText("Usuario o correo");
    fireEvent.change(username, { target: { value: "a" } });
    fireEvent.change(username, { target: { value: "" } });
    expect(screen.queryByText("Escribe tu usuario o tu correo.")).not.toBeInTheDocument();

    fireEvent.blur(username);
    expect(await screen.findByText("Escribe tu usuario o tu correo.")).toBeInTheDocument();
    expect(username).toHaveAttribute("aria-invalid", "true");

    fireEvent.change(username, { target: { value: "ana" } });
    await waitFor(() => expect(screen.queryByText("Escribe tu usuario o tu correo.")).not.toBeInTheDocument());
    expect(loginRequests).toHaveLength(0);
  });

  it("sends the trimmed username and the password as typed", async () => {
    mockApi({});
    renderLogin();

    fill("  ana  ", " clave ");
    submit();

    await waitFor(() => expect(loginRequests).toHaveLength(1));
    expect(await loginRequests[0].json()).toEqual({ username: "ana", password: " clave " });
  });

  it("disables the button while pending and sends one request on a double submit", async () => {
    let answer: (response: Response) => void = () => {};
    mockApi({ login: () => new Promise<Response>((resolve) => (answer = resolve)) });
    renderLogin();

    fill("ana", "clave");
    const form = screen.getByRole("button", { name: "Entrar" }).closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);

    const button = await screen.findByRole("button", { name: "Iniciando sesión…" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    fireEvent.submit(form);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(loginRequests).toHaveLength(1);

    await act(async () => answer(json(200, SIGNED_IN)));
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
  });

  it("shows the API message in one alert on a 401 and clears the password", async () => {
    mockApi({
      login: () => json(401, { error: { code: "invalid_credentials", message: "Usuario o contraseña incorrectos." } }),
    });
    renderLogin();

    fill("ana", "mala");
    submit();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Usuario o contraseña incorrectos. Revísalos e inténtalo de nuevo.",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    const password = screen.getByLabelText("Contraseña");
    await waitFor(() => expect(password).toHaveValue(""));
    expect(password).toHaveFocus();
    expect(assign).not.toHaveBeenCalled();
  });

  it("clears the banner on the next submit", async () => {
    let calls = 0;
    mockApi({
      login: () => {
        calls += 1;
        if (calls === 1) {
          return json(401, { error: { code: "invalid_credentials", message: "Usuario o contraseña incorrectos." } });
        }
        return new Promise<Response>(() => {});
      },
    });
    renderLogin();

    fill("ana", "mala");
    submit();
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    fill("ana", "buena");
    submit();
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  it("shows the network message when the request fails", async () => {
    mockApi({
      login: () => {
        throw new TypeError("Failed to fetch");
      },
    });
    renderLogin();

    fill("ana", "clave");
    submit();

    expect(await screen.findByRole("alert")).toHaveTextContent(NETWORK_MESSAGE);
  });

  it.each([
    ["?next=/records", "/records"],
    ["?next=//evil.com", "/"],
    ["", "/"],
  ])("with %j assigns %s after signing in", async (search, target) => {
    mockApi({});
    renderLogin(search);

    fill("ana", "clave");
    submit();

    await waitFor(() => expect(assign).toHaveBeenCalledWith(target));
    expect(replace).not.toHaveBeenCalled();
  });

  it("replaces the location when the session is already authenticated", async () => {
    mockApi({ me: () => json(200, { user: { id: 1, username: "ana" }, permissions: [] }) });
    renderLogin("?next=/records");

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/records"));
    expect(assign).not.toHaveBeenCalled();
  });

  it("shows no error while the session is loading", () => {
    mockApi({ me: () => new Promise<Response>(() => {}) });
    renderLogin();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled();
    expect(replace).not.toHaveBeenCalled();
  });
});

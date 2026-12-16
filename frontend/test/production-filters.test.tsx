import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProductionScreen } from "@/features/production";
import { linkedFilterLabel, statusAndDateFilters } from "@/features/production/url-state";
import { SessionProvider } from "@/lib/auth";
import { todayInBogota, yesterdayRange } from "@/lib/dates";

const TODAY = "2026-11-26";
const UNDELIVERED = "pending,in_progress,ready";

describe("statusAndDateFilters", () => {
  const range = { from: "2026-11-01", to: "2026-11-10" };

  it("sends a status and the range as they are", () => {
    expect(statusAndDateFilters({ status: "ready", overdue: false }, range, TODAY)).toEqual({
      status: "ready",
      delivery_from: "2026-11-01",
      delivery_to: "2026-11-10",
    });
    expect(statusAndDateFilters({ status: null, overdue: false }, null, TODAY)).toEqual({});
  });

  it("turns overdue into undelivered before today, over any status", () => {
    expect(statusAndDateFilters({ status: "delivered", overdue: true }, null, TODAY)).toEqual({
      status: UNDELIVERED,
      delivery_to: "2026-11-25",
    });
  });

  it("keeps the earlier end date of overdue and a range", () => {
    const end = (to: string) =>
      statusAndDateFilters({ status: null, overdue: true }, { from: "2026-11-01", to }, TODAY).delivery_to;
    expect([end("2026-11-10"), end("2026-11-30")]).toEqual(["2026-11-10", "2026-11-25"]);
  });
});

describe("linkedFilterLabel", () => {
  it("names the filter in words", () => {
    expect(linkedFilterLabel({ status: "ready", overdue: false })).toBe("Estado: Lista para entregar");
    expect(linkedFilterLabel({ status: "ready", overdue: true })).toBe("Entregas vencidas");
    expect(linkedFilterLabel({ status: null, overdue: false })).toBeNull();
  });
});

describe("production screen", () => {
  function renderScreen(search: string) {
    const lists: URLSearchParams[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(input instanceof Request ? input.url : String(input));
        const me = { user: { id: 1, username: "ana" }, permissions: ["production.view"] };
        if (url.pathname !== "/api/auth/me") lists.push(url.searchParams);
        return Response.json(url.pathname === "/api/auth/me" ? me : { items: [] });
      }),
    );
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SessionProvider>
          <NuqsTestingAdapter searchParams={search} hasMemory onUrlUpdate={onUrlUpdate}>
            <ProductionScreen />
          </NuqsTestingAdapter>
        </SessionProvider>
      </QueryClientProvider>,
    );
    return { lists, onUrlUpdate };
  }

  afterEach(() => vi.unstubAllGlobals());

  it.each(["", "&view=list"])("asks for the URL's status, shows it and removes it (%s)", async (view) => {
    const { lists, onUrlUpdate } = renderScreen(`?status=ready${view}`);
    expect(await screen.findByText("Estado: Lista para entregar")).toBeInTheDocument();
    await waitFor(() => expect(lists[0]?.get("status")).toBe("ready"));

    fireEvent.click(screen.getByRole("button", { name: "Quitar filtro Estado: Lista para entregar" }));
    await waitFor(() => expect(lists.at(-1)?.get("status")).toBeNull());
    expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get("status")).toBeNull();
    expect(screen.queryByText("Estado: Lista para entregar")).not.toBeInTheDocument();
  });

  it("asks for the overdue orders and Limpiar filtros clears them", async () => {
    const { lists, onUrlUpdate } = renderScreen("?overdue=true");
    expect(await screen.findByText("Entregas vencidas")).toBeInTheDocument();
    await waitFor(() => expect(lists[0]?.get("status")).toBe(UNDELIVERED));
    expect(lists[0].get("delivery_to")).toBe(yesterdayRange(todayInBogota()).to);

    fireEvent.click(screen.getAllByRole("button", { name: "Limpiar filtros" })[0]);
    await waitFor(() => expect(onUrlUpdate.mock.lastCall?.[0].queryString).toBe(""));
  });
});

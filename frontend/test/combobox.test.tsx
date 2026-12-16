import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Combobox } from "@/components/combobox";

type Option = { id: string; name: string };

const OPTIONS: Option[] = [
  { id: "1", name: "Ana Gómez" },
  { id: "2", name: "Andrés Ruiz" },
];

// jsdom has neither; cmdk scrolls the active item and Radix measures the trigger.
beforeEach(() => {
  vi.useFakeTimers();
  Element.prototype.scrollIntoView ??= () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(() => {
  vi.useRealTimers();
});

function setup(search: (query: string) => Promise<Option[]>, extra = {}) {
  const onChange = vi.fn();
  const onCreate = vi.fn();
  render(
    <Combobox
      label="Persona"
      search={search}
      getOptionLabel={(option) => option.name}
      getOptionValue={(option) => option.id}
      value={null}
      onChange={onChange}
      {...extra}
    />,
  );
  return { onChange, onCreate };
}

async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

// The field's button; the search input inside the list is a combobox too.
function trigger() {
  return screen.getAllByRole("combobox", { name: "Persona" })[0];
}

async function open() {
  fireEvent.click(trigger());
  await wait(0);
}

describe("Combobox", () => {
  it("debounces the search and shows the loading text", async () => {
    const search = vi.fn(async () => OPTIONS);
    setup(search);
    await open();
    const input = screen.getByPlaceholderText("Buscar");

    fireEvent.change(input, { target: { value: "a" } });
    fireEvent.change(input, { target: { value: "an" } });
    expect(screen.getByText("Buscando…")).toBeInTheDocument();
    await wait(299);
    expect(search).not.toHaveBeenCalledWith("a");
    expect(search).not.toHaveBeenCalledWith("an");

    await wait(1);
    expect(search).toHaveBeenCalledWith("an");
    expect(search).not.toHaveBeenCalledWith("a");
    expect(screen.getByRole("option", { name: "Ana Gómez" })).toBeInTheDocument();
  });

  it("ignores the answer to an older query", async () => {
    let answerOld: (options: Option[]) => void = () => {};
    const search = vi.fn((query: string) =>
      query === "a" ? new Promise<Option[]>((resolve) => (answerOld = resolve)) : Promise.resolve([OPTIONS[1]]),
    );
    setup(search);
    await open();
    const input = screen.getByPlaceholderText("Buscar");

    fireEvent.change(input, { target: { value: "a" } });
    await wait(300);
    fireEvent.change(input, { target: { value: "and" } });
    await wait(300);
    await act(async () => answerOld([OPTIONS[0]]));

    expect(screen.getByRole("option", { name: "Andrés Ruiz" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Ana Gómez" })).not.toBeInTheDocument();
  });

  it("asks again when it reopens with the same text", async () => {
    const search = vi.fn(async (): Promise<Option[]> => []);
    setup(search);
    const input = () => screen.getByPlaceholderText("Buscar");
    await open();
    fireEvent.change(input(), { target: { value: "ana" } });
    await wait(300);
    fireEvent.keyDown(input(), { key: "Escape" });
    await wait(0);

    search.mockResolvedValue([OPTIONS[0]]);
    await open();
    fireEvent.change(input(), { target: { value: "ana" } });
    expect(screen.queryByText("Sin resultados")).not.toBeVisible();
    await wait(300);
    expect(screen.getByRole("option", { name: "Ana Gómez" })).toBeInTheDocument();
  });

  it("shows the empty text", async () => {
    setup(async () => []);
    await open();
    await wait(300);

    expect(screen.getByText("Sin resultados")).toBeInTheDocument();
  });

  it("says a search failed and offers no creation", async () => {
    const creating = { createLabel: (query: string) => `Crear "${query}"`, onCreate: vi.fn() };
    setup(async () => Promise.reject(new Error("down")), { ...creating, errorText: "No pudimos buscar." });
    await open();
    fireEvent.change(screen.getByPlaceholderText("Buscar"), { target: { value: "Luis" } });
    await wait(300);

    expect(screen.getByRole("alert")).toHaveTextContent("No pudimos buscar.");
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
    expect(screen.getByText("Sin resultados")).not.toBeVisible();
  });

  it("shows the field's error and tells when focus leaves it closed", () => {
    const onBlur = vi.fn();
    setup(async () => [], { id: "person", error: "Elige una persona.", required: true, onBlur });

    expect(trigger()).toHaveAttribute("id", "person");
    expect(trigger()).toHaveAccessibleDescription("Elige una persona.");
    expect(trigger()).toHaveAttribute("aria-required", "true");
    fireEvent.blur(trigger());
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it("selects with ArrowDown and Enter", async () => {
    const { onChange } = setup(async () => OPTIONS);
    await open();
    await wait(300);
    const input = screen.getByPlaceholderText("Buscar");

    // The first option starts active; ArrowDown moves to the second.
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).toHaveBeenCalledWith(OPTIONS[1]);
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("closes with Escape", async () => {
    setup(async () => OPTIONS);
    await open();
    await wait(300);

    fireEvent.keyDown(screen.getByPlaceholderText("Buscar"), { key: "Escape" });
    await wait(0);

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("calls onCreate with the query from the create item", async () => {
    const onCreate = vi.fn();
    setup(async () => [], { createLabel: (query: string) => `Crear "${query}"`, onCreate });
    await open();
    const input = screen.getByPlaceholderText("Buscar");
    fireEvent.change(input, { target: { value: "Luis" } });
    await wait(300);

    expect(screen.queryByText("Sin resultados")).not.toBeInTheDocument();
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onCreate).toHaveBeenCalledWith("Luis");
  });
});

import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeclarationScreen } from "@/features/declarations";
import { DeclarationWizard } from "@/features/declarations/components/declaration-wizard";
import { filledCard, filledValues, FORM_OPTIONS } from "@/features/declarations/components/story-fixtures";
import { VehiclesStep } from "@/features/declarations/components/vehicles-step";
import {
  DeclarationFormProvider,
  useDeclarationForm,
  useDeclarationProgress,
} from "@/features/declarations/context/declaration-form-context";
import { SAVED_DRAFT_KEY, serializeDraft } from "@/features/declarations/saved-draft";
import type { DeclarationFormOptions, DeclarationFormValues } from "@/features/declarations/schemas";

const saved = () => window.localStorage.getItem(SAVED_DRAFT_KEY);
const save = (values: DeclarationFormValues) => window.localStorage.setItem(SAVED_DRAFT_KEY, serializeDraft(values)!);

beforeEach(() => {
  window.localStorage.clear();
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
  window.scrollTo = () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(() => vi.restoreAllMocks());

function renderVehicles(rules: DeclarationFormOptions = FORM_OPTIONS) {
  render(
    <DeclarationFormProvider rules={rules}>
      <VehiclesStep rules={rules} />
    </DeclarationFormProvider>,
  );
}

const card = (number: number) => within(screen.getByRole("region", { name: `Tarjeta de propiedad ${number}` }));
const total = () => screen.getByRole("status", { name: "Total de placas a fabricar" });

async function choose(within_: ReturnType<typeof within>, label: string, option: string) {
  fireEvent.keyDown(within_.getByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.keyDown(await screen.findByRole("option", { name: option }), { key: "Enter" });
  await waitFor(() => expect(within_.getByRole("combobox", { name: label })).toHaveTextContent(option));
}

describe("Vehículos", () => {
  it("sets the quantity from the type, and the total follows", async () => {
    renderVehicles();
    expect(total()).toHaveTextContent("1");
    await choose(card(1), "Tipo de vehículo", "CARRO PARTICULAR");
    expect(card(1).getByRole("combobox", { name: "Cantidad de placas" })).toHaveTextContent("2");
    expect(total()).toHaveTextContent("2");
    await choose(card(1), "Tipo de vehículo", "MOTO PARTICULAR");
    expect(card(1).getByRole("combobox", { name: "Cantidad de placas" })).toHaveTextContent("1");
    expect(total()).toHaveTextContent("1");
  });

  it("shows the notary note only for a loss", () => {
    renderVehicles();
    const note = () => screen.queryByText(/autentiques en una notaría/);
    expect(note()).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Pérdida o hurto de las placas" }));
    expect(note()).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Deterioro de las placas" }));
    expect(note()).not.toBeInTheDocument();
  });

  it("adds cards up to the limit, and the last one can't be removed", async () => {
    renderVehicles({ ...FORM_OPTIONS, max_cards: 2 });
    const add = screen.getByRole("button", { name: "Agregar tarjeta de propiedad" });
    expect(screen.queryByRole("button", { name: /^Quitar/ })).not.toBeInTheDocument();

    fireEvent.click(add);
    await waitFor(() => expect(card(2).getByRole("combobox", { name: "Tipo de vehículo" })).toHaveFocus());
    expect(add).toBeDisabled();
    expect(add).toHaveAccessibleDescription("Puedes declarar hasta 2 tarjetas de propiedad.");

    fireEvent.click(screen.getByRole("button", { name: "Quitar tarjeta de propiedad 1" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Tarjeta de propiedad 1" })).toHaveFocus());
    expect(screen.queryByRole("button", { name: /^Quitar/ })).not.toBeInTheDocument();
    expect(add).toBeEnabled();
    // The card that stays keeps its index.
    expect(JSON.parse(saved()!).cards).toMatchObject([{ index: 1 }]);
  });

  it("checks a repeated plate again when the other card changes or goes", async () => {
    save(filledValues([filledCard(), filledCard({ index: 1, transit_license: "2" })]));
    renderVehicles();
    const second = () => card(2).getByRole("textbox", { name: "Placa" });
    fireEvent.blur(second());
    await waitFor(() => expect(second()).toHaveAccessibleDescription("Ya está en la tarjeta 1."));

    fireEvent.change(card(1).getByRole("textbox", { name: "Placa" }), { target: { value: "ABC123" } });
    await waitFor(() => expect(second()).not.toHaveAccessibleDescription());
    fireEvent.change(card(1).getByRole("textbox", { name: "Placa" }), { target: { value: "HMF922" } });
    await waitFor(() => expect(second()).toHaveAccessibleDescription("Ya está en la tarjeta 1."));

    fireEvent.click(screen.getByRole("button", { name: "Quitar tarjeta de propiedad 1" }));
    await waitFor(() => expect(card(1).getByRole("textbox", { name: "Placa" })).not.toHaveAccessibleDescription());
  });

  it("shows one message at a time under the plate", async () => {
    save(filledValues([filledCard({ plate_number: "AB12" })]));
    renderVehicles();
    const plate = screen.getByRole("textbox", { name: "Placa" });
    fireEvent.blur(plate);
    await waitFor(() => expect(plate).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getAllByText(/Escribe la placa con/)).toHaveLength(1);
    expect(plate).toHaveAccessibleDescription(/por ejemplo HMF922/);
  });
});

describe("DeclarationFormProvider", () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <DeclarationFormProvider rules={FORM_OPTIONS}>{children}</DeclarationFormProvider>
  );
  const renderForm = () =>
    renderHook(() => ({ form: useDeclarationForm(), progress: useDeclarationProgress() }), { wrapper });

  it("throws outside the provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useDeclarationForm())).toThrow(/inside DeclarationFormProvider/);
    expect(() => renderHook(() => useDeclarationProgress())).toThrow(/inside DeclarationFormProvider/);
  });

  it("saves as the user types, never a consent", () => {
    const { result } = renderForm();
    act(() => result.current.form.setValue("declarant.name", "Ana"));
    expect(saved()).toContain("Ana");
    act(() => {
      result.current.form.setValue("accept_data_policy", true);
      result.current.form.setValue("marketing_consent", "SI");
    });
    expect(saved()).not.toMatch(/accept|marketing|"SI"/);
  });

  it("clears the saved draft for good, and keeps the form", () => {
    save(filledValues());
    const { result, rerender } = renderForm();
    act(() => result.current.form.clearSavedDraft());
    rerender();
    act(() => result.current.form.setValue("accept_data_policy", true));
    expect(saved()).toBeNull();
    expect(result.current.form.getValues("declarant.name")).toBe("Ana María Ruiz");
  });

  it("erases everything and goes back to Datos", async () => {
    save(filledValues());
    const { result } = renderForm();
    act(() => {
      result.current.form.setValue("accept_data_policy", true);
      result.current.form.setValue("marketing_consent", "NO");
    });
    await act(() => result.current.progress.next());
    expect(result.current.progress.step).toBe("vehicles");
    act(() => result.current.form.eraseAll());
    expect(result.current.progress.step).toBe("data");
    expect(result.current.form.getValues()).toMatchObject({ acting_as: "", accept_data_policy: false, marketing_consent: "" });
    expect(saved()).toBeNull();
  });

  it("still works when storage is blocked", () => {
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    const { result } = renderForm();
    act(() => result.current.form.setValue("declarant.name", "Ana"));
    expect(result.current.form.getValues("declarant.name")).toBe("Ana");
  });

  it("typing in a field doesn't render the wizard again", () => {
    let wizardRenders = 0;
    function Counter() {
      useDeclarationForm();
      useDeclarationProgress();
      wizardRenders++;
      return null;
    }
    render(
      <DeclarationFormProvider rules={FORM_OPTIONS}>
        <Counter />
        <DeclarationWizard options={FORM_OPTIONS} />
      </DeclarationFormProvider>,
    );
    const before = wizardRenders;
    fireEvent.change(screen.getByRole("textbox", { name: "Nombre completo" }), { target: { value: "Ana" } });
    expect(screen.getByRole("textbox", { name: "Nombre completo" })).toHaveValue("Ana");
    expect(wizardRenders).toBe(before);
  });
});

it("offers to retry while offline instead of loading forever, and loads once back", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(FORM_OPTIONS)));
  onlineManager.setOnline(false);
  try {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DeclarationScreen />
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("No pudimos conectar con el servidor.");
    act(() => onlineManager.setOnline(true));
    expect(await screen.findByRole("heading", { name: "Datos" })).toBeInTheDocument();
  } finally {
    onlineManager.setOnline(true);
    vi.unstubAllGlobals();
  }
});

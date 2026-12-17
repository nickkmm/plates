import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { toastError, toastSuccess } from "@/components/toast";
import { Toaster } from "@/components/toaster";

describe("toasts", () => {
  it("shows Undo on a success toast and calls it once", async () => {
    const onUndo = vi.fn();
    render(<Toaster />);
    act(() => {
      toastSuccess("Cambio guardado", { undo: { onUndo } });
    });

    expect(await screen.findByText("Cambio guardado")).toBeInTheDocument();
    const undo = screen.getByRole("button", { name: "Deshacer" });
    fireEvent.click(undo);
    fireEvent.click(undo);
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it("shows a link that opens in another tab", async () => {
    render(<Toaster />);
    act(() => {
      toastSuccess("Pedido 598 guardado", { link: { label: "Ver pedido", href: "/orders?order=598" } });
    });

    const link = await screen.findByRole("link", { name: /Ver pedido/ });
    expect(link).toHaveAttribute("href", "/orders?order=598");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("shows an error toast", async () => {
    render(<Toaster />);
    act(() => {
      toastError("No pudimos guardar");
    });

    expect(await screen.findByText("No pudimos guardar")).toBeInTheDocument();
  });
});

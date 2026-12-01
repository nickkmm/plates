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

  it("shows an error toast", async () => {
    render(<Toaster />);
    act(() => {
      toastError("No pudimos guardar");
    });

    expect(await screen.findByText("No pudimos guardar")).toBeInTheDocument();
  });
});

import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PhotoThumbnail } from "@/components/photo-thumbnail";

function open() {
  render(<PhotoThumbnail src="/api/declarations/1/files/id_front" label="Cédula, frente" />);
  fireEvent.click(screen.getByRole("button", { name: "Cédula, frente" }));
  return screen.getByRole("dialog", { name: "Cédula, frente" });
}

describe("PhotoThumbnail zoom", () => {
  it("zooms with + and -, resets with 0 and stops at 100 % and 300 %", () => {
    const dialog = open();
    const frame = within(dialog).getByRole("group", { name: /^Cédula, frente, al/ });
    expect(within(dialog).getByText("100 %")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Alejar" })).toBeDisabled();

    fireEvent.keyDown(frame, { key: "+" });
    expect(within(dialog).getByText("150 %")).toBeInTheDocument();
    expect(within(dialog).getByRole("img", { name: "Cédula, frente" })).toHaveClass("w-[150%]");
    for (let i = 0; i < 4; i += 1) fireEvent.keyDown(frame, { key: "+" });
    expect(within(dialog).getByText("300 %")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Acercar" })).toBeDisabled();

    fireEvent.keyDown(frame, { key: "-" });
    expect(within(dialog).getByText("200 %")).toBeInTheDocument();
    fireEvent.keyDown(frame, { key: "0" });
    expect(within(dialog).getByText("100 %")).toBeInTheDocument();
  });

  it("zooms with the buttons and starts at 100 % when reopened", () => {
    const dialog = open();
    fireEvent.click(within(dialog).getByRole("button", { name: "Acercar" }));
    expect(within(dialog).getByText("150 %")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Restablecer" }));
    expect(within(dialog).getByText("100 %")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Acercar" }));

    fireEvent.keyDown(dialog, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Cédula, frente" }));
    expect(within(screen.getByRole("dialog", { name: "Cédula, frente" })).getByText("100 %")).toBeInTheDocument();
  });

  it("leaves Ctrl and + to the browser", () => {
    const dialog = open();
    fireEvent.keyDown(within(dialog).getByRole("group"), { key: "+", ctrlKey: true });
    expect(within(dialog).getByText("100 %")).toBeInTheDocument();
  });
});

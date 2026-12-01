import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { SidePanel } from "@/components/side-panel";
import { Button } from "@/components/ui/button";

function Harness({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Ver detalle</Button>
      <SidePanel
        open={open}
        onOpenChange={(next) => {
          onOpenChange(next);
          setOpen(next);
        }}
        title="Detalle"
        footer={<Button>Guardar</Button>}
      >
        <p>Contenido</p>
      </SidePanel>
    </>
  );
}

describe("SidePanel", () => {
  it("moves focus inside, closes on Esc and returns focus to the trigger", async () => {
    const onOpenChange = vi.fn();
    render(<Harness onOpenChange={onOpenChange} />);
    const trigger = screen.getByRole("button", { name: "Ver detalle" });
    trigger.focus();
    fireEvent.click(trigger);

    const panel = await screen.findByRole("dialog", { name: "Detalle" });
    await waitFor(() => expect(panel).toContainElement(document.activeElement as HTMLElement));
    expect(screen.getByRole("button", { name: "Cerrar" })).toBeInTheDocument();

    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});

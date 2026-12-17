import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ThemeProvider } from "next-themes";
import { toastError, toastSuccess } from "./toast";
import { Toaster } from "./toaster";
import { Button } from "./ui/button";

// The Toaster reads the theme from next-themes, so this story mounts its
// provider, which then owns the dark class instead of the toolbar.
const meta = {
  title: "Components/Toast",
  component: Toaster,
  decorators: [
    (Story) => (
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <Story />
      </ThemeProvider>
    ),
  ],
} satisfies Meta<typeof Toaster>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Buttons: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => toastSuccess("Pedido guardado")}>Éxito</Button>
      <Button
        onClick={() =>
          toastSuccess("Pedido 4127 pasó a En realización", {
            undo: { onUndo: () => toastSuccess("Cambio deshecho") },
          })
        }
      >
        Éxito con Deshacer
      </Button>
      <Button
        onClick={() => toastSuccess("Pedido 598 guardado", { link: { label: "Ver pedido", href: "/orders?order=598" } })}
      >
        Éxito con enlace
      </Button>
      <Button variant="destructive" onClick={() => toastError("No pudimos guardar el pedido. Intenta de nuevo.")}>
        Error
      </Button>
      <Toaster />
    </div>
  ),
};

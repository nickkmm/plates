import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "@/components/ui/button";
import { BrandFrame } from "./brand-frame";

const meta = {
  title: "Features/Auth/BrandFrame",
  component: BrandFrame,
  parameters: { layout: "fullscreen" },
  args: {
    children: (
      <>
        <h1 className="text-2xl leading-tight font-semibold">Transportes del Valle</h1>
        <p className="mt-2 text-sm leading-normal text-muted-foreground">Pronto podrás armar y enviar tus pedidos desde aquí.</p>
      </>
    ),
  },
} satisfies Meta<typeof BrandFrame>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithoutAction: Story = {};

export const WithSignOut: Story = {
  args: {
    action: (
      <Button variant="ghost" size="sm">
        Cerrar sesión
      </Button>
    ),
  },
};

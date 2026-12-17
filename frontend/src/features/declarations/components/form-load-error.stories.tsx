import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { FormLoadError } from "./form-load-error";

const meta = {
  title: "Features/Declarations/FormLoadError",
  component: FormLoadError,
  args: {
    message: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.",
    onRetry: fn(),
  },
} satisfies Meta<typeof FormLoadError>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Offline: Story = {};

export const ServerError: Story = { args: { message: "Algo salió mal. Intenta de nuevo en unos minutos." } };

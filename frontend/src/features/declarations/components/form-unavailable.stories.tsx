import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FormUnavailable } from "./form-unavailable";

const meta = {
  title: "Features/Declarations/FormUnavailable",
  component: FormUnavailable,
  args: { message: "El formulario no está disponible por ahora. Acércate al mostrador de INGSE." },
} satisfies Meta<typeof FormUnavailable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

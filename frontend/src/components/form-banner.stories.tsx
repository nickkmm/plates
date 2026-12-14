import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FormBanner } from "./form-banner";

const meta = {
  title: "Components/FormBanner",
  component: FormBanner,
  args: { message: "No se puede eliminar un rol con usuarios asignados." },
  render: (args) => (
    <div className="max-w-md">
      <FormBanner {...args} />
    </div>
  ),
} satisfies Meta<typeof FormBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const LongMessage: Story = {
  args: { message: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo." },
};

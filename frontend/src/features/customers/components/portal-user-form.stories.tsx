import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn, userEvent, within } from "storybook/test";
import { ApiError } from "@/lib/api/errors";
import { PortalUserForm } from "./portal-user-form";

const meta = {
  title: "Features/Customers/PortalUserForm",
  component: PortalUserForm,
  args: { id: "portal-user", onInvite: fn(), onCreate: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PortalUserForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};

export const SuggestedEmail: Story = { args: { suggestedEmail: "ana@tramites.example" } };

export const FieldErrors: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Usar contraseña temporal" }));
    await userEvent.type(canvas.getByLabelText("Correo"), "ana");
    await userEvent.type(canvas.getByLabelText("Contraseña temporal"), "corta");
    await userEvent.click(canvas.getByRole("button", { name: "Crear usuario" }));
  },
};

export const EmailExists: Story = {
  args: { error: new ApiError(409, "email_exists", "Ya hay un usuario con ese correo.") },
};

export const Banner: Story = {
  args: {
    error: new ApiError(
      409,
      "customer_not_eligible",
      "Este cliente necesita tipo y número de documento antes de tener acceso al portal.",
    ),
  },
};

export const Pending: Story = { args: { pending: true } };

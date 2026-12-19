import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { ApiError } from "@/lib/api/errors";
import { PasswordChangeCard } from "./password-change-card";
import { PasswordChangeForm } from "./password-change-form";

const meta = {
  title: "Features/Account/PasswordChangeForm",
  component: PasswordChangeForm,
  args: { onSubmit: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <PasswordChangeCard>
          <Story />
        </PasswordChangeCard>
      </div>
    ),
  ],
} satisfies Meta<typeof PasswordChangeForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};

export const ClientErrors: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText("Nueva contraseña"), "corta");
    await userEvent.type(canvas.getByLabelText("Repite la nueva contraseña"), "otra");
    await userEvent.click(canvas.getByRole("button", { name: "Cambiar contraseña" }));
    await expect(canvas.getByText("La contraseña debe tener al menos 10 caracteres.")).toBeVisible();
  },
};

export const WrongCurrentPassword: Story = {
  args: {
    error: new ApiError(400, "invalid_fields", "Revisa los campos marcados.", {
      current_password: "La contraseña actual no es correcta.",
    }),
  },
};

export const Banner: Story = {
  args: { error: new ApiError(0, "network_error", "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.") },
};

export const Pending: Story = { args: { pending: true } };

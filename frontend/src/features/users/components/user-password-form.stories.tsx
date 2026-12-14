import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ApiError } from "@/lib/api/errors";
import { UserPasswordForm } from "./user-password-form";

const meta = {
  title: "Features/Users/UserPasswordForm",
  component: UserPasswordForm,
  args: { onSubmit: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof UserPasswordForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const FieldErrors: Story = {
  name: "400 invalid_fields",
  args: {
    error: new ApiError(400, "invalid_fields", "Revisa los campos marcados e intenta de nuevo.", {
      password: "La contraseña debe tener al menos 10 caracteres.",
    }),
  },
};

export const Mismatch: Story = {
  args: {
    error: new ApiError(400, "invalid_fields", "Revisa los campos marcados e intenta de nuevo.", {
      password_confirm: "Las contraseñas no coinciden.",
    }),
  },
};

export const Banner: Story = {
  args: { error: new ApiError(0, "network_error", "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.") },
};

export const Saving: Story = { args: { pending: true } };

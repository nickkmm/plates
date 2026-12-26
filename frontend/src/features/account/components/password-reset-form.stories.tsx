import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PasswordResetForm } from "./password-reset-form";

const meta = {
  title: "Features/Account/PasswordResetForm",
  component: PasswordResetForm,
  args: { onSubmit: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PasswordResetForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};

export const Banner: Story = {
  args: { error: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo." },
};

export const Pending: Story = { args: { pending: true } };

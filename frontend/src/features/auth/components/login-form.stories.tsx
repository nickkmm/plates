import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn, userEvent, within } from "storybook/test";
import { NETWORK_MESSAGE } from "@/lib/api/errors";
import { WRONG_CREDENTIALS_MESSAGE } from "../schemas";
import { LoginForm } from "./login-form";
import { LoginLayout } from "./login-layout";

const meta = {
  title: "Features/Auth/LoginForm",
  component: LoginForm,
  args: { onSubmit: fn() },
} satisfies Meta<typeof LoginForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const FieldErrors: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Entrar" }));
  },
};

export const Submitting: Story = { args: { pending: true } };

export const WrongCredentials: Story = {
  args: { error: WRONG_CREDENTIALS_MESSAGE, passwordRejected: true },
};

export const NetworkError: Story = { args: { error: NETWORK_MESSAGE } };

export const PasswordShown: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText("Contraseña"), "clave");
    await userEvent.click(canvas.getByRole("button", { name: "Mostrar contraseña" }));
  },
};

export const LongUsername: Story = {
  play: async ({ canvasElement }) => {
    const username = within(canvasElement).getByLabelText("Usuario o correo");
    await userEvent.type(username, "usuario.con.un.nombre.muy.largo.para.el.campo@ingse.example");
  },
};

export const FullScreen: Story = {
  decorators: [
    (Story) => (
      <div className="flex min-h-screen flex-col">
        <LoginLayout>
          <Story />
        </LoginLayout>
      </div>
    ),
  ],
  parameters: { layout: "fullscreen" },
};

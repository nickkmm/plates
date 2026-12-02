import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "@/components/ui/button";
import { NoPermissionState } from "./no-permission-state";
import { NotFoundState } from "./not-found-state";
import { StatusMessage } from "./status-message";

const meta = {
  title: "Features/Shell/StatusMessage",
  component: StatusMessage,
  args: {
    title: "No pudimos cargar esta página",
    message: "Revisa tu conexión e inténtalo de nuevo.",
    action: <Button variant="primary">Reintentar</Button>,
  },
} satisfies Meta<typeof StatusMessage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NotFound: Story = { render: () => <NotFoundState /> };

export const NoPermission: Story = { render: () => <NoPermissionState /> };

export const PageError: Story = {};

export const SessionError: Story = {
  args: { title: "No pudimos cargar tu sesión.", message: "Revisa tu conexión e inténtalo de nuevo." },
};

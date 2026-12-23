import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StatusBadge } from "./status-badge";

const meta = {
  title: "Components/StatusBadge",
  component: StatusBadge,
  args: { tone: "neutral", label: "Inactivo" },
} satisfies Meta<typeof StatusBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Neutral: Story = {};

export const AllTones: Story = {
  render: () => (
    <div className="flex flex-wrap gap-x-6 gap-y-2">
      <StatusBadge tone="neutral" label="Inactivo" />
      <StatusBadge tone="info" label="Nueva" />
      <StatusBadge tone="success" label="Activo" />
      <StatusBadge tone="warning" label="Vence hoy" />
      <StatusBadge tone="danger" label="Vencida" />
    </div>
  ),
};

export const WithoutSign: Story = { args: { label: "Del sistema", sign: false } };

export const LongLabel: Story = {
  args: { tone: "warning", label: "Pendiente de revisión por la Secretaría de Movilidad del municipio" },
  decorators: [
    (Story) => (
      <div className="w-64">
        <Story />
      </div>
    ),
  ],
};

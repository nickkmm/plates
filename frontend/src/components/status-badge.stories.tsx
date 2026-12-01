import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StatusBadge } from "./status-badge";

const meta = {
  title: "Components/StatusBadge",
  component: StatusBadge,
  args: { tone: "neutral", label: "Por realizar" },
} satisfies Meta<typeof StatusBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Neutral: Story = {};

export const AllTones: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <StatusBadge tone="neutral" label="Por realizar" />
      <StatusBadge tone="info" label="En realización" />
      <StatusBadge tone="success" label="Lista para entregar" />
      <StatusBadge tone="warning" label="Vence hoy" />
      <StatusBadge tone="danger" label="Vencida" />
    </div>
  ),
};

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

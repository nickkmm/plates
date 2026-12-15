import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DetailList } from "./detail-list";

const meta = {
  title: "Features/Production/DetailList",
  component: DetailList,
  decorators: [(Story) => <div className="max-w-md"><Story /></div>],
  args: {
    items: [
      { label: "Cliente", value: "TRANSITOS SAS" },
      { label: "Guía", value: null },
      { label: "Observaciones", value: "Entregar en la sede norte antes de las 10 de la mañana, preguntar por la gerente de la oficina" },
    ],
  },
} satisfies Meta<typeof DetailList>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Default: Story = {};
export const DefaultDark: Story = { ...Default, ...dark };

export const OneRow: Story = { args: { items: [{ label: "Teléfono", value: "3001112233" }] } };
export const OneRowDark: Story = { ...OneRow, ...dark };

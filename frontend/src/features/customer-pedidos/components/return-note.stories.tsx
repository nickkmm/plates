import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ReturnNote } from "./return-note";

const meta = {
  title: "Features/CustomerPedidos/ReturnNote",
  component: ReturnNote,
  args: { note: "La placa HMF92 está incompleta.\nEscríbela con sus tres números.", current: true },
} satisfies Meta<typeof ReturnNote>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Current: Story = {};
export const CurrentDark: Story = { ...Current, ...dark };

export const Earlier: Story = { args: { current: false } };
export const EarlierDark: Story = { ...Earlier, ...dark };

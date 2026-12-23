import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { LineWarnings } from "./line-warnings";
import { storyLine, STORY_PLATE_ORDER, WARNED_LINE } from "./story-fixtures";

const meta = {
  title: "Features/CustomerPedidos/LineWarnings",
  component: LineWarnings,
  args: { line: WARNED_LINE, canOpenOrders: true },
} satisfies Meta<typeof LineWarnings>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Several: Story = {};
export const SeveralDark: Story = { ...Several, ...dark };

export const OneOrder: Story = { args: { line: storyLine(1, { other_orders: [STORY_PLATE_ORDER] }) } };
export const OneOrderDark: Story = { ...OneOrder, ...dark };

export const WithoutLinks: Story = { args: { canOpenOrders: false } };
export const WithoutLinksDark: Story = { ...WithoutLinks, ...dark };

export const Nothing: Story = { args: { line: storyLine(1) } };
export const NothingDark: Story = { ...Nothing, ...dark };

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TextLink } from "./text-link";

const meta = {
  title: "Features/CustomerPedidos/TextLink",
  component: TextLink,
  args: { href: "/orders?order=41", linked: true, children: "4127" },
} satisfies Meta<typeof TextLink>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Linked: Story = {};
export const LinkedDark: Story = { ...Linked, ...dark };

export const PlainText: Story = { args: { linked: false } };
export const PlainTextDark: Story = { ...PlainText, ...dark };

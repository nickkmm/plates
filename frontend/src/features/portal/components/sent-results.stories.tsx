import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { storySent } from "@/features/portal/story-providers";
import { SentResults } from "./sent-results";

const meta = {
  title: "Features/Portal/SentResults",
  component: SentResults,
  args: { pedidos: [storySent()], plate: "", onClear: fn() },
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof SentResults>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Results: Story = {};

export const NothingSent: Story = { args: { pedidos: [] } };

export const NoMatch: Story = { args: { pedidos: [], plate: "ABC123" } };

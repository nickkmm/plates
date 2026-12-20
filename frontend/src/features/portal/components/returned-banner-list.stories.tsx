import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { STORY_RETURNED } from "@/features/portal/story-providers";
import { ReturnedBannerList } from "./returned-banner-list";

const meta = {
  title: "Features/Portal/ReturnedBannerList",
  component: ReturnedBannerList,
  args: { pedidos: [STORY_RETURNED] },
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof ReturnedBannerList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const One: Story = {};

export const Two: Story = { args: { pedidos: [STORY_RETURNED, { ...STORY_RETURNED, id: 10, number: "P-0240" }] } };

export const None: Story = { args: { pedidos: [] } };

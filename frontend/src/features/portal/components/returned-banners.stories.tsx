import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { STORY_RETURNED, StoryProviders } from "@/features/portal/story-providers";
import { ReturnedBanners } from "./returned-banners";

const meta = {
  title: "Features/Portal/ReturnedBanners",
  component: ReturnedBanners,
  decorators: [(Story) => <StoryProviders returned={[STORY_RETURNED]}><div className="max-w-[640px]"><Story /></div></StoryProviders>],
} satisfies Meta<typeof ReturnedBanners>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

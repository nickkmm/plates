import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { STORY_LINES, STORY_RETURNED, StoryProviders } from "@/features/portal/story-providers";
import { PortalScreen } from "./portal-screen";

const meta = {
  title: "Features/Portal/PortalScreen",
  component: PortalScreen,
} satisfies Meta<typeof PortalScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [(Story) => <StoryProviders lines={STORY_LINES}><Story /></StoryProviders>],
};

export const Returned: Story = {
  decorators: [
    (Story) => (
      <StoryProviders returned={[STORY_RETURNED]}>
        <Story />
      </StoryProviders>
    ),
  ],
};

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { STORY_RETURNED, StoryProviders, storySent } from "@/features/portal/story-providers";
import { ReturnedEditor } from "./returned-editor";

const meta = {
  title: "Features/Portal/ReturnedEditor",
  component: ReturnedEditor,
  args: { pedido: storySent(STORY_RETURNED) },
  decorators: [(Story) => <StoryProviders><div className="max-w-[1080px]"><Story /></div></StoryProviders>],
} satisfies Meta<typeof ReturnedEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithLines: Story = {};

export const WithoutLines: Story = { args: { pedido: storySent({ ...STORY_RETURNED, lines: [] }) } };

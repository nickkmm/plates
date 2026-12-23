import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { STORY_RETURNED, StoryProviders, storySent } from "@/features/portal/story-providers";
import { ResendDialog } from "./resend-dialog";

const meta = {
  title: "Features/Portal/ResendDialog",
  component: ResendDialog,
  args: { open: true, onOpenChange: fn(), pedido: storySent(STORY_RETURNED) },
  decorators: [(Story) => <StoryProviders><div className="max-w-[640px]"><Story /></div></StoryProviders>],
} satisfies Meta<typeof ResendDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const StoredMethodChosen: Story = {};

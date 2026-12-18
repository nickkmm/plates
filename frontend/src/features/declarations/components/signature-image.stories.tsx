import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { STORY_PHOTO } from "./story-fixtures";
import { SignatureImage } from "./signature-image";

const meta = {
  title: "Features/Declarations/SignatureImage",
  component: SignatureImage,
  args: { src: STORY_PHOTO },
} satisfies Meta<typeof SignatureImage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

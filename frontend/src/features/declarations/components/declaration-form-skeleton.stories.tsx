import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DeclarationFormSkeleton } from "./declaration-form-skeleton";

const meta = {
  title: "Features/Declarations/DeclarationFormSkeleton",
  component: DeclarationFormSkeleton,
} satisfies Meta<typeof DeclarationFormSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loading: Story = {};

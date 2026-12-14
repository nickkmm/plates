import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DeclarationCardDetails } from "./declaration-card-details";
import { storyCard } from "./story-fixtures";

const meta = {
  title: "Features/Production/DeclarationCardDetails",
  component: DeclarationCardDetails,
  decorators: [(Story) => <div className="max-w-md"><Story /></div>],
  args: { declarationId: 12, card: storyCard(1, { has_front: false, has_back: false, has_used_plates: false }), number: 1 },
} satisfies Meta<typeof DeclarationCardDetails>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Deterioration: Story = {};
export const DeteriorationDark: Story = { ...Deterioration, ...dark };

export const Loss: Story = {
  args: { card: storyCard(2, { reason: "PÉRDIDA", is_loss: true, has_front: false, has_back: false, has_used_plates: false }), number: 2 },
};
export const LossDark: Story = { ...Loss, ...dark };

export const FailedPhotos: Story = { args: { card: storyCard(1) } };
export const FailedPhotosDark: Story = { ...FailedPhotos, ...dark };

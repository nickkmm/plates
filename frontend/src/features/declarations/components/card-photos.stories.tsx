import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { filledCard, filledValues } from "./story-fixtures";
import { CardPhotos } from "./card-photos";
import { withForm } from "./story-form";

const meta = {
  title: "Features/Declarations/CardPhotos",
  component: CardPhotos,
  args: { number: 1, card: filledCard() },
} satisfies Meta<typeof CardPhotos>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { decorators: [withForm({ values: filledValues() })] };

export const Missing: Story = { decorators: [withForm({ values: filledValues(), check: "photos" })] };

export const Filled: Story = { decorators: [withForm({ values: filledValues(), withPhotos: true })] };

export const PlatesLost: Story = { decorators: [withForm({ values: filledValues(), withPhotos: true, platesLost: [0] })] };

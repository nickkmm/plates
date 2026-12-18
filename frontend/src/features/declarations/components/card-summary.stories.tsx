import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { CardSummary } from "./card-summary";
import { filledCard } from "./story-fixtures";

const meta = {
  title: "Features/Declarations/CardSummary",
  component: CardSummary,
  args: { number: 1, card: filledCard(), platesLost: false },
} satisfies Meta<typeof CardSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const PlatesLost: Story = {
  args: { number: 2, card: filledCard({ reason: "PÉRDIDA", plate_number: "KWD91G", vehicle_type: "MOTO PARTICULAR", plate_quantity: 1 }), platesLost: true },
};

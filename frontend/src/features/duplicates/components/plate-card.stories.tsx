import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PlateCard } from "./plate-card";
import { LONG_CUSTOMER, MATCH, storyPlate } from "./story-fixtures";

const meta = {
  title: "Features/Duplicates/PlateCard",
  component: PlateCard,
  args: { title: "Placa marcada", plate: storyPlate(1) },
  decorators: [(Story) => <div className="max-w-lg"><Story /></div>],
} satisfies Meta<typeof PlateCard>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Flagged: Story = {};
export const FlaggedDark: Story = { ...Flagged, ...dark };

export const Voided: Story = { args: { plate: storyPlate(1, { is_voided: true, plate_number: null }) } };
export const VoidedDark: Story = { ...Voided, ...dark };

export const Match: Story = { args: { title: "Coincidencia", plate: { ...MATCH, order: { ...MATCH.order, customer: LONG_CUSTOMER } } } };
export const MatchDark: Story = { ...Match, ...dark };

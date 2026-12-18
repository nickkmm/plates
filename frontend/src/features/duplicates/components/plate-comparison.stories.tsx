import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PlateComparison } from "./plate-comparison";
import { LONG_CUSTOMER, MATCH, storyPlate } from "./story-fixtures";

const meta = {
  title: "Features/Duplicates/PlateComparison",
  component: PlateComparison,
  args: { plate: storyPlate(1), match: MATCH },
  decorators: [(Story) => <div className="max-w-3xl"><Story /></div>],
} satisfies Meta<typeof PlateComparison>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const SomeDifferences: Story = {};
export const SomeDifferencesDark: Story = { ...SomeDifferences, ...dark };

export const NoDifferences: Story = { args: { match: storyPlate(1) } };
export const NoDifferencesDark: Story = { ...NoDifferences, ...dark };

export const AllDifferent: Story = {
  args: {
    plate: storyPlate(1, { is_voided: true }),
    match: { ...MATCH, plate_type: "CARRO PÚBLICO", order: { ...MATCH.order, customer: LONG_CUSTOMER } },
  },
};
export const AllDifferentDark: Story = { ...AllDifferent, ...dark };

export const LongNumber: Story = { args: { plate: storyPlate(1, { plate_number: "ESPECIAL 001" }), match: { ...MATCH, plate_number: "ESPECIAL 001" } } };
export const LongNumberDark: Story = { ...LongNumber, ...dark };

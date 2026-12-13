import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PlateTypeChip } from "./plate-type-chip";

// PLATE_TYPES in app/shared/normalize.py.
const TYPES = [
  "MOTO PARTICULAR",
  "CARRO PARTICULAR",
  "MOTO CARRO PARTICULAR",
  "MOTO CARRO PÚBLICO",
  "CARRO PÚBLICO",
  "REMOLQUE",
  "ORNAMENTAL",
];

const meta = {
  title: "Features/Pricing/PlateTypeChip",
  component: PlateTypeChip,
  args: { type: "CARRO PARTICULAR" },
} satisfies Meta<typeof PlateTypeChip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Particular: Story = {};

export const Public: Story = { args: { type: "CARRO PÚBLICO" } };

export const Trailer: Story = { args: { type: "REMOLQUE" } };

export const EveryKind: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {TYPES.map((type) => (
        <PlateTypeChip key={type} type={type} />
      ))}
    </div>
  ),
};

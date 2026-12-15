import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { OrderPlatesTable } from "./order-plates-table";
import { storyPlate } from "./story-fixtures";

const meta = {
  title: "Features/Production/OrderPlatesTable",
  component: OrderPlatesTable,
  decorators: [(Story) => <div className="max-w-md"><Story /></div>],
  args: { plates: [storyPlate(1)] },
} satisfies Meta<typeof OrderPlatesTable>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Empty: Story = { args: { plates: [] } };
export const EmptyDark: Story = { ...Empty, ...dark };

export const One: Story = {};
export const OneDark: Story = { ...One, ...dark };

export const Many: Story = {
  args: {
    plates: [
      storyPlate(1),
      storyPlate(2, { plate_type: "MOTO PARTICULAR", plate_number: "XYZ98D", material: "MOTO PARTICULAR", city: null }),
      storyPlate(3, { plate_type: "CARRO PÚBLICO", plate_number: "TAX100", plate_to: "TAX120", quantity: 21, material: "PÚBLICO" }),
      storyPlate(4, { plate_type: "REMOLQUE", plate_number: "R12345", material: "PÚBLICO", is_plate_annulled: true }),
      storyPlate(5, { plate_number: null, reason: null, vehicle_brand: null, is_voided: true }),
    ],
  },
};
export const ManyDark: Story = { ...Many, ...dark };

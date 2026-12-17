import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { filledCard, filledValues, FORM_OPTIONS } from "./story-fixtures";
import { withForm } from "./story-form";
import { VehiclesStep } from "./vehicles-step";

const meta = {
  title: "Features/Declarations/VehiclesStep",
  component: VehiclesStep,
  args: { rules: FORM_OPTIONS },
} satisfies Meta<typeof VehiclesStep>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneCard: Story = { decorators: [withForm()] };

export const RepeatedPlate: Story = {
  decorators: [
    withForm({
      values: filledValues([filledCard(), filledCard({ index: 1, transit_license: "10099999999" })]),
      showErrors: true,
    }),
  ],
};

export const AtTheLimit: Story = {
  args: { rules: { ...FORM_OPTIONS, max_cards: 2 } },
  decorators: [
    withForm({ values: filledValues([filledCard(), filledCard({ index: 1, plate_number: "KWD91G", vehicle_type: "MOTO PARTICULAR" })]) }),
  ],
};

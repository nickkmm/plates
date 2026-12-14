import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Plate } from "./plate";

const meta = {
  title: "Components/Plate",
  component: Plate,
  args: { number: "ABC123", type: "CARRO PARTICULAR" },
} satisfies Meta<typeof Plate>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MotoParticular: Story = { args: { number: "ABC12D", type: "MOTO PARTICULAR" } };

export const CarroParticular: Story = {};

export const CarroPublico: Story = { args: { number: "TAX123", type: "CARRO PÚBLICO" } };

export const MotoCarroParticular: Story = {
  args: { number: "123ABC", type: "MOTO CARRO PARTICULAR" },
};

export const MotoCarroPublico: Story = { args: { number: "456DEF", type: "MOTO CARRO PÚBLICO" } };

export const Remolque: Story = { args: { number: "R12345", type: "REMOLQUE" } };

export const Ornamental: Story = { args: { number: "INGSE", type: "ORNAMENTAL" } };

export const UnknownType: Story = { args: { number: "XYZ789", type: "BICICLETA" } };

/** The wall display's size. */
export const Large: Story = { args: { size: "lg" } };

export const AllTypes: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Plate number="ABC12D" type="MOTO PARTICULAR" />
      <Plate number="ABC123" type="CARRO PARTICULAR" />
      <Plate number="TAX123" type="CARRO PÚBLICO" />
      <Plate number="123ABC" type="MOTO CARRO PARTICULAR" />
      <Plate number="456DEF" type="MOTO CARRO PÚBLICO" />
      <Plate number="R12345" type="REMOLQUE" />
      <Plate number="INGSE" type="ORNAMENTAL" />
      <Plate number="XYZ789" type="BICICLETA" />
    </div>
  ),
};

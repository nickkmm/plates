import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { OwnershipCard } from "../schemas";
import { OwnershipCards } from "./ownership-cards";

function card(id: number, plate: string, type: string, brand: string): OwnershipCard {
  return {
    id,
    transit_license: `10020${id}334`,
    plate_number: plate,
    engine_number: null,
    chassis_number: null,
    vehicle_type: type,
    registered_in: "PALMIRA",
    vehicle_brand: brand,
  };
}

const meta = {
  title: "Features/Customers/OwnershipCards",
  component: OwnershipCards,
  args: { cards: [], onRetry: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof OwnershipCards>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loading: Story = { args: { loading: true } };

export const Empty: Story = {};

export const OneCard: Story = { args: { cards: [card(1, "ABC123", "AUTOMOVIL", "MAZDA")] } };

export const SeveralCards: Story = {
  args: {
    cards: [
      card(1, "ABC123", "AUTOMOVIL", "MAZDA"),
      card(2, "XYZ98F", "MOTOCICLETA", "YAMAHA"),
      card(3, "DEF456", "CAMIONETA", "CHEVROLET"),
    ],
  },
};

export const ErrorState: Story = {
  name: "Error",
  args: { error: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo." },
};

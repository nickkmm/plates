import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { filledValues } from "./story-fixtures";
import { PhotoSlot } from "./photo-slot";
import { withForm } from "./story-form";

const meta = {
  title: "Features/Declarations/PhotoSlot",
  component: PhotoSlot,
  args: { photoKey: "declarant_id_front", label: "Cédula (frente)" },
} satisfies Meta<typeof PhotoSlot>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { decorators: [withForm({ values: filledValues() })] };

export const WithHint: Story = {
  args: { photoKey: "card_0_used_plates", label: "Placas usadas", hint: "Muestra las placas que vas a entregar. Si las perdiste, marca Perdí mis placas." },
  decorators: [withForm({ values: filledValues() })],
};

export const Missing: Story = { decorators: [withForm({ values: filledValues(), check: "photos" })] };

export const Filled: Story = { decorators: [withForm({ values: filledValues(), withPhotos: true })] };

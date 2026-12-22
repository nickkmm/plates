import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { emptyDraft } from "@/features/portal/schemas";
import { StoryProviders } from "@/features/portal/story-providers";
import { LineFields } from "./line-fields";

const meta = {
  title: "Features/Portal/LineFields",
  component: LineFields,
  args: { idPrefix: "story", draft: emptyDraft(), errors: {}, onChange: fn(), onBlur: fn() },
  decorators: [(Story) => <StoryProviders><div className="max-w-[640px]"><Story /></div></StoryProviders>],
} satisfies Meta<typeof LineFields>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Plate: Story = {};

export const Range: Story = {
  args: { draft: { ...emptyDraft(), line_type: "rango", plate_type: "REMOLQUE", plate_number: "R12345", plate_to: "R12353", quantity: "9" } },
};

export const CarRange: Story = {
  args: {
    draft: {
      ...emptyDraft(), line_type: "rango", plate_type: "CARRO PARTICULAR", plate_number: "LZP111", plate_to: "LZP120", quantity: "20",
    },
  },
};

export const Errors: Story = {
  args: { errors: { plate_type: "Elige un tipo de placa de la lista.", plate_number: "Escribe la placa.", city: "Ciudad desconocida." } },
};

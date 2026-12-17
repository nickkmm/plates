import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { RadioCards } from "./radio-cards";

const meta = {
  title: "Features/Declarations/RadioCards",
  component: RadioCards,
  args: {
    id: "story-radio",
    label: "Motivo de la solicitud",
    options: [
      { value: "DETERIORO", label: "Deterioro de las placas" },
      { value: "PÉRDIDA", label: "Pérdida o hurto de las placas" },
    ],
    value: "",
    onChange: fn(),
    onBlur: fn(),
  },
} satisfies Meta<typeof RadioCards>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unchosen: Story = {};

export const Chosen: Story = { args: { value: "DETERIORO" } };

export const WithError: Story = { args: { error: "Elige el motivo de la solicitud." } };

export const Inline: Story = {
  args: {
    label: "autorizo el envío de información comercial y ofertas.",
    options: [
      { value: "SI", label: "SÍ" },
      { value: "NO", label: "NO" },
    ],
    inline: true,
  },
};

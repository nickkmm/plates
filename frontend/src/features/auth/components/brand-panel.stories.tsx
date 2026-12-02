import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { BrandPanel } from "./brand-panel";

const meta = {
  title: "Features/Auth/BrandPanel",
  component: BrandPanel,
  args: { slogan: "Una buena señal para ti", footer: "Señalización vial en Palmira desde 1987." },
} satisfies Meta<typeof BrandPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Narrow: Story = {
  globals: { viewport: { value: "mobile1" } },
};

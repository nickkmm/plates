import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PriceEditor } from "./price-editor";

const meta = {
  title: "Features/Pricing/PriceEditor",
  component: PriceEditor,
  args: { plateType: "CARRO PARTICULAR", initial: 95000, onSave: fn(), onCancel: fn(), onInput: fn() },
  decorators: [
    (Story) => (
      <TooltipProvider>
        <Story />
      </TooltipProvider>
    ),
  ],
} satisfies Meta<typeof PriceEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Editing: Story = {};

export const WithoutPrice: Story = { args: { initial: null } };

export const Saving: Story = { args: { saving: true } };

export const FieldError: Story = { args: { initial: 0, error: "El precio tiene que ser mayor que cero." } };

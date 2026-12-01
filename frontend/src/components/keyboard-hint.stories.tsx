import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SaveIcon } from "lucide-react";
import { KeyboardHint } from "./keyboard-hint";
import { Button } from "./ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/tooltip";

const meta = {
  title: "Components/KeyboardHint",
  component: KeyboardHint,
  args: { keys: "Ctrl+K" },
} satisfies Meta<typeof KeyboardHint>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Alone: Story = {};

export const KeyList: Story = { args: { keys: ["Ctrl", "Enter"] } };

export const InTooltip: Story = {
  render: () => (
    <TooltipProvider>
      <div className="pt-12">
        <Tooltip defaultOpen>
          <TooltipTrigger asChild>
            <Button variant="primary">
              <SaveIcon aria-hidden="true" />
              Guardar
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            Guardar <KeyboardHint keys={["Ctrl", "Enter"]} />
          </TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  ),
};

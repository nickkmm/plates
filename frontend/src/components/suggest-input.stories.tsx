import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { userEvent, within } from "storybook/test";
import { useState } from "react";
import { SuggestInput } from "./suggest-input";
import { Label } from "./ui/label";

function Field({ initial = "", disabled = false }: { initial?: string; disabled?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="flex h-64 max-w-xs flex-col gap-2">
      <Label htmlFor="city">Ciudad</Label>
      <SuggestInput
        id="city"
        listLabel="Ciudades"
        suggestions={["CALI", "PALMIRA", "CANDELARIA", "BOGOTÁ"]}
        value={value}
        onChange={setValue}
        disabled={disabled}
      />
    </div>
  );
}

const meta = {
  title: "Components/SuggestInput",
  component: SuggestInput,
  args: { value: "", onChange: () => {}, suggestions: [], listLabel: "Ciudades" },
} satisfies Meta<typeof SuggestInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { render: () => <Field /> };

export const Suggesting: Story = {
  render: () => <Field />,
  play: async ({ canvasElement }) => {
    await userEvent.type(within(canvasElement).getByRole("combobox"), "ca{ArrowDown}");
  },
};

/** Any text is valid, also one no suggestion has. */
export const FreeText: Story = { render: () => <Field initial="BUGALAGRANDE" /> };

export const Disabled: Story = { render: () => <Field initial="CALI" disabled /> };

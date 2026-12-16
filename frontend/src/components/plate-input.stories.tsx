import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { PlateInput } from "./plate-input";
import { Label } from "./ui/label";

// An example rule only: the real plate formats live in the orders feature.
const validate = (value: string) =>
  /^[A-Z]{3}\d{3}$/.test(value) ? null : "Escribe 3 letras y 3 números, por ejemplo ABC123.";

function Field({
  initial = "",
  type,
  withValidate = true,
  disabled = false,
  preview,
}: {
  initial?: string;
  type?: string;
  withValidate?: boolean;
  disabled?: boolean;
  preview?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="plate">Placa</Label>
      <PlateInput
        id="plate"
        value={value}
        onChange={setValue}
        validate={withValidate ? validate : undefined}
        plateType={type}
        disabled={disabled}
        preview={preview}
      />
    </div>
  );
}

const meta = {
  title: "Components/PlateInput",
  component: PlateInput,
  args: { value: "", onChange: () => {} },
} satisfies Meta<typeof PlateInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { render: () => <Field /> };

/** What was typed as "abc 12", already normalized; no validation yet. */
export const RawTyped: Story = { render: () => <Field initial="ABC12" withValidate={false} /> };

/** The screen says when a value is worth drawing as the plate. */
export const WithoutPreview: Story = {
  render: () => <Field initial="ABC12" withValidate={false} preview={false} />,
};

export const Invalid: Story = { render: () => <Field initial="AB12" /> };

export const ValidParticular: Story = {
  render: () => <Field initial="ABC123" type="CARRO PARTICULAR" />,
};

export const ValidPublico: Story = {
  render: () => <Field initial="TAX123" type="CARRO PÚBLICO" />,
};

export const ValidRemolque: Story = { render: () => <Field initial="REM123" type="REMOLQUE" /> };

export const Disabled: Story = {
  render: () => <Field initial="ABC123" type="CARRO PARTICULAR" disabled />,
};

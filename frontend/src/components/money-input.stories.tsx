import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { MoneyInput } from "./money-input";
import { Button } from "./ui/button";
import { Label } from "./ui/label";

function Field({
  initial = null,
  disabled = false,
  error,
}: {
  initial?: number | null;
  disabled?: boolean;
  error?: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <div className="flex w-64 flex-col gap-2">
      <Label htmlFor="price">Precio</Label>
      <MoneyInput
        id="price"
        value={value}
        onChange={setValue}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "price-error" : undefined}
      />
      {error && (
        <p id="price-error" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function InForm() {
  const { control, handleSubmit } = useForm<{ price: number | null }>({
    defaultValues: { price: 45000 },
  });
  const [saved, setSaved] = useState<number | null>(null);
  return (
    <form onSubmit={handleSubmit((data) => setSaved(data.price))} className="flex w-64 flex-col gap-3">
      <Label htmlFor="form-price">Precio</Label>
      <Controller
        name="price"
        control={control}
        render={({ field }) => <MoneyInput id="form-price" {...field} />}
      />
      <Button type="submit">Guardar</Button>
      {saved !== null && <p className="text-sm">Guardado: {saved}</p>}
    </form>
  );
}

const meta = {
  title: "Components/MoneyInput",
  component: MoneyInput,
  args: { value: null, onChange: () => {} },
} satisfies Meta<typeof MoneyInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { render: () => <Field /> };

export const WithValue: Story = { render: () => <Field initial={130000} /> };

export const Disabled: Story = { render: () => <Field initial={130000} disabled /> };

export const Invalid: Story = {
  render: () => <Field error="Escribe un precio mayor que cero." initial={0} />,
};

export const InReactHookForm: Story = { render: () => <InForm /> };

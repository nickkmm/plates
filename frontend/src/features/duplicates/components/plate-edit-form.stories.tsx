import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ApiError } from "@/lib/api/errors";
import { PlateEditForm } from "./plate-edit-form";
import { storyDuplicate } from "./story-fixtures";

const meta = {
  title: "Features/Duplicates/PlateEditForm",
  component: PlateEditForm,
  args: { plate: storyDuplicate(1), onSubmit: fn(), onCancel: fn(), error: null, saving: false },
  decorators: [(Story) => <div className="max-w-lg"><Story /></div>],
} satisfies Meta<typeof PlateEditForm>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Ready: Story = {};
export const ReadyDark: Story = { ...Ready, ...dark };

export const OldValues: Story = { args: { plate: storyDuplicate(1, { plate_type: "BICICLETA", plate_number: "VIEJA 1", is_voided: true }) } };
export const OldValuesDark: Story = { ...OldValues, ...dark };

export const FieldErrors: Story = {
  args: {
    error: new ApiError(400, "invalid_fields", "Revisa los campos marcados e intenta de nuevo.", {
      plate_type: "No reconocemos ese tipo de placa. Elige uno de la lista.",
      plate_number: "La placa no tiene el formato de su tipo.",
      quantity: "La cantidad tiene que ser un número entero de 0 a 100.000. Corrígela e intenta de nuevo.",
    }),
  },
};
export const FieldErrorsDark: Story = { ...FieldErrors, ...dark };

export const SaveError: Story = { args: { error: new ApiError(403, "forbidden", "No tienes permiso para hacer esto.") } };
export const SaveErrorDark: Story = { ...SaveError, ...dark };

export const Saving: Story = { args: { saving: true } };
export const SavingDark: Story = { ...Saving, ...dark };

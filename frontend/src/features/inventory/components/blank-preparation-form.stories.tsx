import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ApiError } from "@/lib/api/errors";
import { BlankPreparationForm } from "./blank-preparation-form";
import { BlankPreparationFormFooter } from "./blank-preparation-form-footer";

const meta = {
  title: "Features/Inventory/BlankPreparationForm",
  component: BlankPreparationForm,
  args: {
    formId: "blank-preparation-form",
    categories: ["CARRO PARTICULAR", "MOTO PARTICULAR", "PÚBLICO"],
    onSubmit: fn(),
  },
  decorators: [
    (Story, { args }) => (
      <div className="flex max-w-md flex-col gap-4">
        <Story />
        <div className="flex justify-end gap-2 border-t pt-4">
          <BlankPreparationFormFooter formId="blank-preparation-form" onCancel={() => {}} pending={args.pending} />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof BlankPreparationForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const FieldErrors: Story = {
  args: {
    error: new ApiError(400, "invalid_fields", "Revisa los campos marcados e intenta de nuevo.", {
      category: "Elige la categoría.",
      quantity: "La cantidad tiene que ser mayor que cero.",
      prep_date: "Escribe una fecha válida.",
      prepared_by: "El nombre es demasiado largo.",
    }),
  },
};

export const SaveError: Story = {
  name: "Banner",
  args: {
    error: new ApiError(403, "forbidden", "No tienes permiso para hacer esto."),
  },
};

export const Saving: Story = { args: { pending: true } };

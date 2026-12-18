import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { describedByOf, FormField } from "./form-field";
import { Input } from "./ui/input";

const ID = "story-field";

const meta = {
  title: "Components/FormField",
  component: FormField,
  args: { id: ID, label: "Usuario", children: null },
  render: (args) => (
    <div className="max-w-sm">
      <FormField {...args}>
        <Input
          id={ID}
          className="h-11"
          aria-invalid={args.error ? true : undefined}
          aria-describedby={describedByOf(ID, args.error, args.hint, args.notice)}
        />
      </FormField>
    </div>
  ),
} satisfies Meta<typeof FormField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = {};

export const Required: Story = { args: { required: true } };

export const WithHint: Story = {
  args: { hint: "De 3 a 50 caracteres: letras, números, punto, guion o guion bajo." },
};

export const WithNotice: Story = {
  args: { label: "N.º de pedido", notice: "No pudimos leer el N.º de pedido. Escríbelo antes de guardar." },
};

export const WithError: Story = {
  args: {
    hint: "De 3 a 50 caracteres: letras, números, punto, guion o guion bajo.",
    error: "Ese usuario ya existe.",
  },
};

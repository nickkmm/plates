import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/errors";
import type { Role } from "../schemas";
import { CreateUserForm } from "./create-user-form";

const ROLES: Role[] = [
  { name: "admin", label: "Administrador", is_system: true, user_count: 1, permission_count: 13 },
  { name: "point_of_sale", label: "Punto de venta", is_system: true, user_count: 2, permission_count: 6 },
  { name: "production", label: "Producción", is_system: true, user_count: 2, permission_count: 4 },
  { name: "custom_1a2b3c4d", label: "Bodega", is_system: false, user_count: 0, permission_count: 1 },
];

const meta = {
  title: "Features/Users/CreateUserForm",
  component: CreateUserForm,
  args: { formId: "create-user-form", roles: ROLES, onSubmit: fn() },
  decorators: [
    (Story, { args }) => (
      <div className="flex max-w-md flex-col gap-4">
        <Story />
        <div className="flex justify-end gap-2 border-t pt-4">
          <Button type="submit" form="create-user-form" variant="primary" loading={args.pending}>
            Crear usuario
          </Button>
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof CreateUserForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const FieldErrors: Story = {
  name: "400 invalid_fields",
  args: {
    error: new ApiError(400, "invalid_fields", "Revisa los campos marcados e intenta de nuevo.", {
      username: "El usuario debe tener entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo.",
      password: "La contraseña debe tener al menos 10 caracteres.",
      password_confirm: "Las contraseñas no coinciden.",
      roles: "Elige al menos un rol.",
    }),
  },
};

export const UsernameExists: Story = {
  name: "409 username_exists",
  args: { error: new ApiError(409, "username_exists", "Ese usuario ya existe.") },
};

export const Banner: Story = {
  args: { error: new ApiError(403, "forbidden", "No tienes permiso para hacer esto.") },
};

export const Saving: Story = { args: { pending: true } };

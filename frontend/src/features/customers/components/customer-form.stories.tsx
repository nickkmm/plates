import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ApiError } from "@/lib/api/errors";
import type { Customer } from "../schemas";
import { CustomerForm } from "./customer-form";
import { CustomerFormFooter } from "./customer-form-footer";

const CLIENTE: Customer = {
  id: 12,
  name: "MARIA LOPEZ",
  type: "CLIENTE",
  document_type: "CÉDULA",
  document_number: "1020304050",
  document_relation: "DUEÑO",
  phone: "3001112233",
  email: "maria@correo.com",
  address: "CALLE 1 # 2-3",
  neighborhood: "CENTRO",
  municipality: "PALMIRA",
  parent: null,
  members: [],
  billing: { name: "MARIA LOPEZ", document_type: "CÉDULA", document_number: "1020304050" },
};
const COMPANY = { id: 30, name: "FLOTA ANDINA SAS" };
const NO_ADDRESS = { document_relation: null, address: null, neighborhood: null, municipality: null };

const meta = {
  title: "Features/Customers/CustomerForm",
  component: CustomerForm,
  args: { customer: CLIENTE, formId: "customer-form", onSubmit: fn() },
  decorators: [
    (Story, { args }) => (
      <div className="flex max-w-md flex-col gap-4">
        <Story />
        <div className="flex justify-end gap-2 border-t pt-4">
          <CustomerFormFooter formId="customer-form" onCancel={() => {}} pending={args.pending} />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof CustomerForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Cliente: Story = {};

export const Gestor: Story = {
  args: { customer: { ...CLIENTE, name: "GESTIONES EL VALLE", type: "GESTOR", document_type: "NIT", document_relation: null } },
};

export const Empresa: Story = {
  args: { customer: { ...CLIENTE, name: "MOTOS DEL SUR SAS", type: "EMPRESA", document_type: "NIT", ...NO_ADDRESS } },
};

export const Transito: Story = {
  name: "Tránsito",
  args: { customer: { ...CLIENTE, name: "TRANSITO DE PALMIRA", type: "TRÁNSITO", document_type: "NIT", ...NO_ADDRESS } },
};

export const WithoutData: Story = {
  args: {
    customer: {
      ...CLIENTE,
      name: "CLIENTE HISTORICO",
      type: null,
      document_type: null,
      document_number: null,
      phone: null,
      email: null,
      ...NO_ADDRESS,
    },
  },
};

export const FieldErrors: Story = {
  args: {
    error: new ApiError(400, "invalid_fields", "Revisa los campos marcados e intenta de nuevo.", {
      name: "El nombre no puede quedar vacío.",
      type: "El tipo de cliente no es válido.",
    }),
  },
};

export const NameConflict: Story = {
  name: "Name conflict (409)",
  args: {
    error: new ApiError(409, "customer_name_exists", "Ya existe otro cliente con el nombre 'PTO.V'."),
  },
};

export const SaveError: Story = {
  args: {
    error: new ApiError(0, "network_error", "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo."),
  },
};

export const Saving: Story = { args: { pending: true } };

export const BelongsToCompany: Story = {
  args: {
    customer: {
      ...CLIENTE,
      document_type: null,
      document_number: null,
      parent: COMPANY,
      billing: { name: COMPANY.name, document_type: "NIT", document_number: "900123456" },
    },
  },
};

export const CompanyWithMembers: Story = {
  args: { customer: { ...CLIENTE, ...NO_ADDRESS, name: COMPANY.name, type: "EMPRESA", members: [{ id: 31, name: "FLOTA ANDINA ANA" }] } },
};

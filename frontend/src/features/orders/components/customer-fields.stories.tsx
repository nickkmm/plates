import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { Customer } from "@/features/customers";
import { customerValues } from "@/features/orders/customer-rules";
import { type CustomerField, EMPTY_CUSTOMER_FIELDS } from "@/features/orders/draft-schema";
import { CustomerFields } from "./customer-fields";
import { TextField } from "./text-field";

const STORED: Customer = {
  id: 12, name: "MARIA LOPEZ", type: "CLIENTE", document_type: "CÉDULA", document_number: "1020304050",
  document_relation: null, phone: "3001112233", email: null, address: null, neighborhood: null, municipality: null,
  parent: null, members: [], billing: { name: "MARIA LOPEZ", document_type: "CÉDULA", document_number: "1020304050" },
};

const meta = {
  title: "Features/Orders/CustomerFields",
  component: CustomerFields,
  args: {
    ...customerValues(EMPTY_CUSTOMER_FIELDS, null),
    idOf: (field) => `story-${field}`, errorOf: (() => undefined) as (field: CustomerField) => string | undefined, onChange: fn(), onBlur: fn(),
  },
} satisfies Meta<typeof CustomerFields>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NewCustomer: Story = {
  args: { nameField: <TextField id="story-name" label="Nombre" value="LUIS PEREZ" onChange={() => {}} required /> },
};

/** What is stored is locked; the gaps can be filled in. */
export const StoredCustomer: Story = { args: customerValues(EMPTY_CUSTOMER_FIELDS, STORED) };

/** A company has no relation and no address. */
export const Company: Story = { args: customerValues({ ...EMPTY_CUSTOMER_FIELDS, type: "EMPRESA" }, null) };

export const WithErrors: Story = {
  args: {
    errorOf: (field) =>
      field === "document_number" ? "Escribe el número de documento del cliente." : undefined,
  },
};

export const Saving: Story = { args: { ...customerValues(EMPTY_CUSTOMER_FIELDS, STORED), disabled: true } };

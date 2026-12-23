import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { SaveConflictDialog } from "./save-conflict-dialog";

const ORDER = { id: 41, order_number: "4127", order_date: "2026-05-04", customer: "PTO.V" };

const meta = {
  title: "Features/Orders/SaveConflictDialog",
  component: SaveConflictDialog,
  args: {
    conflict: { kind: "order_number", orders: [ORDER] },
    saving: false, linked: true, onCancel: fn(), onConfirm: fn(), onReplace: fn(), customerName: "LUIS PEREZ", onSelectCustomer: fn(), onSelectCompany: fn(),
  },
  // The dialog is drawn in a portal: the accessibility scan waits for something in the story itself.
  decorators: [
    (Story) => (
      <>
        <p>Nuevo pedido</p>
        <Story />
      </>
    ),
  ],
} satisfies Meta<typeof SaveConflictDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OrderNumber: Story = {};

export const CustomerDocument: Story = {
  args: { conflict: { kind: "customer", customers: [{ id: 12, name: "MARIA LOPEZ", company: null }] } },
};

const COMPANY = { id: 30, name: "FLOTA ANDINA SAS" };
export const CompanyDocument: Story = {
  args: { conflict: { kind: "customer", customers: [{ ...COMPANY, company: COMPANY }] } },
};

export const Plates: Story = {
  args: {
    conflict: {
      kind: "plates",
      plates: [
        { plate_number: "KWD91G", orders: [ORDER, { ...ORDER, id: 42, order_number: "4130" }] },
        { plate_number: "HMF922", orders: [] },
      ],
    },
  },
};

export const Saving: Story = { args: { saving: true } };

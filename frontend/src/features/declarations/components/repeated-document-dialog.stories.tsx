import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { RepeatedDocumentDialog } from "./repeated-document-dialog";

const meta = {
  title: "Features/Declarations/RepeatedDocumentDialog",
  component: RepeatedDocumentDialog,
  args: {
    repeated: {
      person: { name: "MARIA LOPES", document_number: "1020304050" },
      customers: [{ id: 12, name: "MARIA LOPEZ", company: null }],
    },
    saving: false,
    onCancel: fn(),
    onAnswer: fn(),
  },
  decorators: [
    (Story) => (
      <>
        <p>Declaración #12</p>
        <Story />
      </>
    ),
  ],
} satisfies Meta<typeof RepeatedDocumentDialog>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const OneCustomer: Story = {};
export const OneCustomerDark: Story = { ...OneCustomer, ...dark };

export const SeveralCustomers: Story = {
  args: {
    repeated: {
      person: { name: "MARIA LOPES", document_number: "1020304050" },
      customers: [{ id: 12, name: "MARIA LOPEZ", company: null }, { id: null, name: "MARIA LOPEZ RUIZ", company: null }],
    },
  },
};
export const SeveralCustomersDark: Story = { ...SeveralCustomers, ...dark };

const COMPANY = { id: 30, name: "FLOTA ANDINA SAS" };
export const Company: Story = {
  args: {
    repeated: {
      person: { name: "MARIA LOPES", document_number: "900123456" },
      customers: [{ ...COMPANY, company: COMPANY }],
    },
  },
};
export const CompanyDark: Story = { ...Company, ...dark };

export const Saving: Story = { args: { saving: true } };
export const SavingDark: Story = { ...Saving, ...dark };

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { DuplicateRow } from "./duplicate-row";
import { LONG_CUSTOMER, storyDuplicate } from "./story-fixtures";

const meta = {
  title: "Features/Duplicates/DuplicateRow",
  component: DuplicateRow,
  args: { plate: storyDuplicate(1), selected: false, onSelect: fn(), onOpen: fn() },
  decorators: [(Story) => <div className="max-w-96"><Story /></div>],
} satisfies Meta<typeof DuplicateRow>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Closed: Story = {};
export const ClosedDark: Story = { ...Closed, ...dark };

export const Open: Story = { args: { selected: true } };
export const OpenDark: Story = { ...Open, ...dark };

export const Voided: Story = { args: { plate: storyDuplicate(1, { is_voided: true }), selected: true } };
export const VoidedDark: Story = { ...Voided, ...dark };

export const WithoutNumber: Story = { args: { plate: storyDuplicate(1, { plate_number: null }) } };
export const WithoutNumberDark: Story = { ...WithoutNumber, ...dark };

export const LongCustomer: Story = { args: { plate: storyDuplicate(1, { order: { ...storyDuplicate(1).order, customer: LONG_CUSTOMER } }) } };
export const LongCustomerDark: Story = { ...LongCustomer, ...dark };

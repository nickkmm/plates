import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { DuplicateList } from "./duplicate-list";
import { LONG_CUSTOMER, storyDuplicate } from "./story-fixtures";

const meta = {
  title: "Features/Duplicates/DuplicateList",
  component: DuplicateList,
  args: {
    items: [
      storyDuplicate(1),
      storyDuplicate(3, { plate_type: "CARRO PÚBLICO", plate_number: "VKH210", is_voided: true }),
      storyDuplicate(4, { plate_number: null, order: { ...storyDuplicate(4).order, customer: LONG_CUSTOMER } }),
    ],
    selectedId: 3,
    onSelect: fn(),
    onOpen: fn(),
  },
  decorators: [(Story) => <div className="max-w-96"><Story /></div>],
} satisfies Meta<typeof DuplicateList>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Rows: Story = {};
export const RowsDark: Story = { ...Rows, ...dark };

export const OneRow: Story = { args: { items: [storyDuplicate(1)], selectedId: null } };
export const OneRowDark: Story = { ...OneRow, ...dark };

export const ManyRows: Story = { args: { items: Array.from({ length: 30 }, (_, index) => storyDuplicate(index + 1)) } };
export const ManyRowsDark: Story = { ...ManyRows, ...dark };

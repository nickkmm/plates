import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { DeletePlateDialog } from "./delete-plate-dialog";
import { storyDuplicate } from "./story-fixtures";

const meta = {
  title: "Features/Duplicates/DeletePlateDialog",
  component: DeletePlateDialog,
  args: { plate: storyDuplicate(1), open: true, onOpenChange: fn(), onConfirm: fn(), saving: false },
} satisfies Meta<typeof DeletePlateDialog>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Open: Story = {};
export const OpenDark: Story = { ...Open, ...dark };

export const WithoutNumber: Story = { args: { plate: storyDuplicate(1, { plate_number: null }) } };
export const WithoutNumberDark: Story = { ...WithoutNumber, ...dark };

export const Deleting: Story = { args: { saving: true } };
export const DeletingDark: Story = { ...Deleting, ...dark };

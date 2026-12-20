import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PORTAL_DOCUMENT_MESSAGE, PORTAL_TYPE_MESSAGE } from "../schemas";
import { PortalIneligible } from "./portal-ineligible";

const meta = {
  title: "Features/Customers/PortalIneligible",
  component: PortalIneligible,
  args: { reason: { field: "type", message: PORTAL_TYPE_MESSAGE }, onEditField: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PortalIneligible>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WrongType: Story = {};

export const MissingDocument: Story = { args: { reason: { field: "document_type", message: PORTAL_DOCUMENT_MESSAGE } } };

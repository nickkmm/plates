import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PortalCredentials } from "./portal-credentials";

const meta = {
  title: "Features/Customers/PortalCredentials",
  component: PortalCredentials,
  args: { username: "ana@tramites.example", temporaryPassword: "Valle-2026-temporal", onCopy: fn(), onDone: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PortalCredentials>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Narrow: Story = { globals: { viewport: { value: "mobile1" } } };

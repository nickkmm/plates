import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { NotarizationSection } from "./notarization-section";
import { APPROVED } from "./story-fixtures";

const awaiting = {
  ...APPROVED,
  stage: "awaiting_notarization",
  notarization: { needed: true, received: false, received_at: null, received_by: null },
};
const received = {
  ...awaiting,
  stage: "ready",
  notarization: { needed: true, received: true, received_at: "2026-12-15T14:00:00Z", received_by: "ana" },
};

const meta = {
  title: "Features/Declarations/NotarizationSection",
  component: NotarizationSection,
  args: { declaration: awaiting, onNotarizedChange: fn(), saving: false },
  decorators: [(Story) => <div className="max-w-2xl"><Story /></div>],
} satisfies Meta<typeof NotarizationSection>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Awaiting: Story = {};
export const AwaitingDark: Story = { ...Awaiting, ...dark };

export const Received: Story = { args: { declaration: received } };
export const ReceivedDark: Story = { ...Received, ...dark };

/** Its order exists: the mark can't be undone. */
export const Attended: Story = {
  args: { declaration: { ...received, stage: "attended", attended_order: { id: 77, order_number: "8123", production_status: "pending" } } },
};
export const AttendedDark: Story = { ...Attended, ...dark };

/** No PÉRDIDA card: the PDF is optional. */
export const Optional: Story = { args: { declaration: APPROVED } };
export const OptionalDark: Story = { ...Optional, ...dark };

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { fn } from "storybook/test";
import { TooltipProvider } from "@/components/ui/tooltip";
import { OrderCard } from "./order-card";
import { OrderCardActions } from "./order-card-actions";
import { MANY_PLATES, TODAY, dayFromToday, storyOrder } from "./story-fixtures";

const actions = (status: string, canBack = true) => (
  <OrderCardActions orderNumber="8001" status={status} canForward canBack={canBack} onForward={fn()} onBack={fn()} />
);

const meta = {
  title: "Features/Production/OrderCard",
  component: OrderCard,
  args: { order: storyOrder(1), today: TODAY },
  decorators: [
    (Story) => (
      <NuqsTestingAdapter>
        <TooltipProvider>
          <div className="max-w-72">
            <Story />
          </div>
        </TooltipProvider>
      </NuqsTestingAdapter>
    ),
  ],
} satisfies Meta<typeof OrderCard>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Overdue: Story = { args: { order: storyOrder(1, { delivery_date: dayFromToday(-2) }), actions: actions("pending", false) } };
export const OverdueDark: Story = { ...Overdue, ...dark };

export const Today: Story = { args: { order: storyOrder(1, { delivery_date: TODAY, status: "in_progress" }), actions: actions("in_progress") } };
export const TodayDark: Story = { ...Today, ...dark };

export const NoDate: Story = { args: { order: storyOrder(1, { delivery_date: null, status: "ready" }), actions: actions("ready") } };
export const NoDateDark: Story = { ...NoDate, ...dark };

export const Declaration: Story = { args: { order: storyOrder(1, { has_declaration: true }) } };
export const DeclarationDark: Story = { ...Declaration, ...dark };

export const ManyPlates: Story = { args: { order: storyOrder(1, { plates: MANY_PLATES }) } };
export const ManyPlatesDark: Story = { ...ManyPlates, ...dark };

export const LongCustomer: Story = {
  args: { order: storyOrder(1, { customer: "SECRETARÍA DE TRÁNSITO Y TRANSPORTE DEL MUNICIPIO DE PALMIRA VALLE" }) },
};
export const LongCustomerDark: Story = { ...LongCustomer, ...dark };

/** production.view only: no buttons, no menu, no handle. */
export const ReadOnly: Story = { args: { order: storyOrder(1, { delivery_date: TODAY, has_declaration: true }) } };
export const ReadOnlyDark: Story = { ...ReadOnly, ...dark };

/** The wall display: larger type and plates, read-only. */
export const Wall: Story = {
  args: { order: storyOrder(1, { delivery_date: dayFromToday(-1), has_declaration: true, plates: MANY_PLATES }), size: "wall" },
  decorators: [(Story) => <div className="max-w-96"><Story /></div>],
};
export const WallDark: Story = { ...Wall, ...dark };

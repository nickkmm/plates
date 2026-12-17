import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DASHBOARD } from "@/features/dashboard/story-fixtures";
import { PlatesByDay } from "./plates-by-day";

const meta = {
  title: "Features/Dashboard/PlatesByDay",
  component: PlatesByDay,
  decorators: [
    (Story) => (
      <TooltipProvider>
        <Story />
      </TooltipProvider>
    ),
  ],
  args: { days: DASHBOARD.plates_by_day },
} satisfies Meta<typeof PlatesByDay>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const AllZeros: Story = { args: { days: DASHBOARD.plates_by_day.map(({ date }) => ({ date, count: 0 })) } };

export const DefaultNarrow: Story = { ...Default, globals: { viewport: { value: "mobile1" } } };

export const DefaultDark: Story = { ...Default, globals: { theme: "dark" } };

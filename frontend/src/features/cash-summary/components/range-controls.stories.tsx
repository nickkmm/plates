import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { thisMonthRange, thisWeekRange, todayInBogota, todayRange, yesterdayRange } from "@/lib/dates";
import { RangeControls } from "./range-controls";

const today = todayInBogota();

const meta = {
  title: "Features/CashSummary/RangeControls",
  component: RangeControls,
  args: {
    value: todayRange(today),
    activePreset: "Hoy",
    onPreset: () => {},
    onCustom: () => {},
  },
} satisfies Meta<typeof RangeControls>;

export default meta;
type Story = StoryObj<typeof meta>;

// The same story under the dark theme.
const dark = { globals: { theme: "dark" } };

export const Today: Story = {};
export const TodayDark: Story = { ...Today, ...dark };

export const Yesterday: Story = { args: { value: yesterdayRange(today), activePreset: "Ayer" } };
export const YesterdayDark: Story = { ...Yesterday, ...dark };

export const ThisWeek: Story = { args: { value: thisWeekRange(today), activePreset: "Esta semana" } };
export const ThisWeekDark: Story = { ...ThisWeek, ...dark };

export const ThisMonth: Story = { args: { value: thisMonthRange(today), activePreset: "Este mes" } };
export const ThisMonthDark: Story = { ...ThisMonth, ...dark };

export const CustomRange: Story = { args: { value: { from: "2026-11-03", to: "2026-11-18" }, activePreset: null } };
export const CustomRangeDark: Story = { ...CustomRange, ...dark };

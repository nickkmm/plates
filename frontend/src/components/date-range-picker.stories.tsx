import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import {
  thisMonthRange,
  thisWeekRange,
  todayInBogota,
  todayRange,
  yesterdayRange,
  type DateRange,
} from "@/lib/dates";
import { DateRangePicker } from "./date-range-picker";

const PRESETS = [
  { label: "Hoy", range: todayRange },
  { label: "Ayer", range: yesterdayRange },
  { label: "Esta semana", range: thisWeekRange },
  { label: "Este mes", range: thisMonthRange },
];

function Example({ initial = null, open = false }: { initial?: DateRange | null; open?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="w-72">
      <DateRangePicker
        label="Fechas del cuadre"
        value={value}
        onChange={setValue}
        presets={PRESETS}
        defaultOpen={open}
      />
    </div>
  );
}

const today = todayInBogota();

const meta = {
  title: "Components/DateRangePicker",
  component: DateRangePicker,
  args: { value: null, onChange: () => {} },
} satisfies Meta<typeof DateRangePicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { render: () => <Example /> };

export const Today: Story = { render: () => <Example initial={todayRange(today)} /> };

export const Yesterday: Story = { render: () => <Example initial={yesterdayRange(today)} /> };

export const ThisWeek: Story = { render: () => <Example initial={thisWeekRange(today)} /> };

export const ThisMonth: Story = { render: () => <Example initial={thisMonthRange(today)} /> };

export const CustomRange: Story = {
  render: () => <Example initial={{ from: "2026-11-03", to: "2026-11-18" }} />,
};

export const CalendarOpen: Story = {
  render: () => <Example initial={{ from: "2026-11-03", to: "2026-11-18" }} open />,
};

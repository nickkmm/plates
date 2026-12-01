import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DateRangePicker } from "@/components/date-range-picker";
import { todayInBogota, todayRange } from "@/lib/dates";

beforeEach(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

describe("DateRangePicker", () => {
  it("shows the range as dd/mm/yyyy, and a single day once", () => {
    const { rerender } = render(
      <DateRangePicker value={{ from: "2026-11-30", to: "2026-12-03" }} onChange={() => {}} />,
    );
    expect(screen.getByRole("button")).toHaveTextContent("30/11/2026 - 03/12/2026");

    rerender(<DateRangePicker value={{ from: "2026-12-03", to: "2026-12-03" }} onChange={() => {}} />);
    expect(screen.getByRole("button")).toHaveTextContent(/^03\/12\/2026$/);
  });

  it("starts the calendar weeks on Monday", () => {
    render(<DateRangePicker value={null} onChange={() => {}} defaultOpen />);

    const days = within(screen.getByRole("grid")).getAllByRole("button");
    expect(days[0]).toHaveAccessibleName(/^lunes,/);
    expect(days[6]).toHaveAccessibleName(/^domingo,/);
  });

  it("applies a preset from today in Bogota", () => {
    const onChange = vi.fn();
    render(
      <DateRangePicker
        value={null}
        onChange={onChange}
        presets={[{ label: "Hoy", range: todayRange }]}
        defaultOpen
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Hoy" }));

    const today = todayInBogota();
    expect(onChange).toHaveBeenCalledWith({ from: today, to: today });
  });
});

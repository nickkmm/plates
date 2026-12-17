"use client";

import { parseAsString, useQueryStates } from "nuqs";
import { useRef } from "react";
import { FormBanner } from "@/components/form-banner";
import { PageHeader } from "@/components/page-header";
import { useCashSummary } from "@/features/cash-summary/api/use-cash-summary";
import { CashSummaryContent } from "@/features/cash-summary/components/cash-summary-content";
import { CashSummaryNoPermission } from "@/features/cash-summary/components/cash-summary-no-permission";
import { DownloadPdfButton } from "@/features/cash-summary/components/download-pdf-button";
import { RangeControls } from "@/features/cash-summary/components/range-controls";
import { activePreset, effectiveRange, RANGE_PRESETS } from "@/features/cash-summary/schemas";
import { ApiError } from "@/lib/api/errors";
import { todayInBogota } from "@/lib/dates";

const URL_STATE = {
  from: parseAsString.withDefault(""),
  to: parseAsString.withDefault(""),
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

// /cash-summary: the range lives in the URL (?from=&to=, blank is today), so
// a reload or a shared link shows the same report. A preset writes its
// dates, except Hoy, which clears them.
export function CashSummaryView() {
  const [params, setParams] = useQueryStates(URL_STATE);
  const today = todayInBogota();
  const range = effectiveRange(params, today);
  const summary = useCashSummary(range);
  const presetsRef = useRef<HTMLDivElement>(null);

  const choosePreset = (label: string) => {
    const preset = RANGE_PRESETS.find((entry) => entry.label === label);
    if (!preset) return;
    const next = preset.range(today);
    void setParams(label === "Hoy" ? { from: null, to: null } : next);
  };

  const status = summary.error instanceof ApiError ? summary.error.status : null;
  if (status === 403) return <CashSummaryNoPermission />;
  const valid = DAY.test(range.from) && DAY.test(range.to);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Cuadre de caja"
        actions={summary.data && !summary.error && <DownloadPdfButton range={range} />}
      />
      <RangeControls
        ref={presetsRef}
        value={valid ? range : null}
        activePreset={activePreset(range, today)}
        onPreset={choosePreset}
        onCustom={(next) => void setParams(next)}
      />
      {status === 400 && summary.error ? (
        <FormBanner message={summary.error.message} />
      ) : (
        <CashSummaryContent
          query={summary}
          onChangeRange={() => presetsRef.current?.querySelector("button")?.focus()}
        />
      )}
    </div>
  );
}

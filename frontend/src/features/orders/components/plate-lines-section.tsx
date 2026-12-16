"use client";

import { PlusIcon } from "lucide-react";
import { useMemo } from "react";
import { KeyboardHint } from "@/components/keyboard-hint";
import { Button } from "@/components/ui/button";
import { useCities } from "@/features/orders/api/use-cities";
import { FormSection } from "@/features/orders/components/form-section";
import { LoadErrorNotice } from "@/features/orders/components/load-error-notice";
import { PlateLine } from "@/features/orders/components/plate-line";
import { useDraftLines } from "@/features/orders/context/order-draft-context";
import { useSaving } from "@/features/orders/context/order-save-context";
import { useAddLine } from "@/features/orders/hooks/use-add-line";
import { useTariffs } from "@/features/orders/hooks/use-tariffs";
import { plateToLookUp, repeatedPlates } from "@/features/orders/line-rules";
import { usePrices } from "@/features/pricing";

// The plates of the order, one line each, and the button that adds another.
export function PlateLinesSection() {
  const lines = useDraftLines();
  const tariffs = useTariffs();
  const prices = usePrices();
  const cities = useCities();
  const addLine = useAddLine();
  const saving = useSaving();
  const repeated = useMemo(() => repeatedPlates(lines), [lines]);

  return (
    <FormSection title="Placas">
      {!prices.data && prices.error && (
        <LoadErrorNotice
          message="No pudimos cargar las tarifas. Escribe el valor o reintenta."
          onRetry={() => void prices.refetch()}
          retrying={prices.isFetching}
        />
      )}
      <ol className="divide-y rounded-lg border bg-card">
        {lines.map((line, index) => (
          <PlateLine
            key={line.id}
            line={line}
            number={index + 1}
            repeated={repeated.has(plateToLookUp(line) ?? "")}
            tariffs={tariffs}
            cities={cities}
          />
        ))}
      </ol>
      <Button variant="ghost" className="w-full" disabled={saving} onClick={addLine} aria-keyshortcuts="Alt+N">
        <PlusIcon aria-hidden="true" />
        Agregar placa
        <span aria-hidden="true" className="ml-1 hidden font-normal xl:inline">
          <KeyboardHint keys="Alt+N" />
        </span>
      </Button>
    </FormSection>
  );
}

"use client";

import { type KeyboardEvent, memo, useId } from "react";
import { Button } from "@/components/ui/button";
import { useOrderLookup } from "@/features/orders/api/use-order-lookup";
import { ExistingOrdersWarning } from "@/features/orders/components/existing-orders-warning";
import { type LineField, PlateLineFields } from "@/features/orders/components/plate-line-fields";
import { useDraftActions, useDraftErrors, useDraftNotices, useDraftSource } from "@/features/orders/context/order-draft-context";
import { useSaving } from "@/features/orders/context/order-save-context";
import type { DraftLine } from "@/features/orders/draft-schema";
import { fieldId } from "@/features/orders/field-id";
import { useAddLine, useRemoveLine } from "@/features/orders/hooks/use-add-line";
import { useCheckField } from "@/features/orders/hooks/use-draft-field";
import { plateToLookUp, requiresCity } from "@/features/orders/line-rules";
import { shownPrice, type Tariffs } from "@/features/orders/totals";
import { lineKey } from "@/features/orders/validate-draft";
import { usePermission } from "@/lib/auth";

type PlateLineProps = {
  line: DraftLine;
  /** Its position on screen, from 1. */
  number: number;
  /** Its plate is also on another line. */
  repeated: boolean;
  tariffs: Tariffs;
  cities: readonly string[];
};

// One plate line, wired to the draft. Memoized: typing in a line renders only that line.
export const PlateLine = memo(function PlateLine({ line, number, repeated, tariffs, cities }: PlateLineProps) {
  const { id } = line;
  const titleId = useId();
  const errors = useDraftErrors();
  const notices = useDraftNotices();
  const source = useDraftSource();
  const { dispatch } = useDraftActions();
  const check = useCheckField();
  const addLine = useAddLine();
  const removeLine = useRemoveLine();
  const saving = useSaving();
  const plate = plateToLookUp(line);
  // The declaration's own plates are what this order attends: no duplicates.
  const exempt = plate !== null && source.kind === "declaration" && source.exempt_plates.includes(plate);
  const orders = useOrderLookup("plate_number", exempt ? null : plate);
  const canViewOrders = usePermission("records.view");
  const warningId = fieldId(lineKey(id, "warning"));

  function handleBlur(field: LineField) {
    if (field === "city" && requiresCity(line.line_type)) dispatch({ type: "leaveCity", id });
    check(lineKey(id, field));
  }

  // Enter in a text field starts the next plate; a list that used the key for
  // choosing has already marked it as handled.
  function handleKeyDown(event: KeyboardEvent) {
    const modified = event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;
    if (event.key !== "Enter" || modified || event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (!(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    if (!event.repeat) addLine();
  }

  return (
    <li>
      <div role="group" aria-labelledby={titleId} onKeyDown={handleKeyDown} className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <h3 id={titleId} className="text-sm font-semibold text-foreground">
            Línea {number}
          </h3>
          <Button
            variant="ghost"
            disabled={saving}
            aria-label={`Quitar línea ${number}`}
            onClick={() => removeLine(id)}
          >
            Quitar
          </Button>
        </div>
        <PlateLineFields
          line={line}
          price={shownPrice(line, tariffs)}
          cities={cities}
          idOf={(field) => fieldId(lineKey(id, field))}
          errorOf={(field) => errors[lineKey(id, field)]}
          noticeOf={(field) => notices[lineKey(id, field)]}
          warning={{
            id: warningId,
            node: <ExistingOrdersWarning id={warningId} orders={orders} linked={canViewOrders} repeated={repeated} />,
          }}
          onLineType={(lineType) => dispatch({ type: "setLineType", id, lineType })}
          onPlateType={(plateType) =>
            dispatch({ type: "setPlateType", id, plateType, hasTariff: tariffs.has(plateType) })
          }
          onText={(field, value) => dispatch({ type: "setLineField", id, field, value })}
          onCity={(city) => dispatch({ type: "setCity", id, city })}
          onPrice={(price) => dispatch({ type: "setPrice", id, price })}
          onBlur={handleBlur}
          disabled={saving}
        />
      </div>
    </li>
  );
});

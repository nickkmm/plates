import { useMemo } from "react";
import type { Tariffs } from "@/features/orders/totals";
import { type PlateTypePrice, usePrices } from "@/features/pricing";

export function toTariffs(prices: readonly PlateTypePrice[] | undefined): Tariffs {
  return new Map((prices ?? []).flatMap((row) => (row.unit_price === null ? [] : [[row.plate_type, row.unit_price]])));
}

/** The current tariffs; none while they load or after they fail. */
export function useTariffs(): Tariffs {
  const { data } = usePrices();
  return useMemo(() => toTariffs(data), [data]);
}

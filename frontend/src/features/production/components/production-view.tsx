"use client";

import { useQueryStates } from "nuqs";
import { ProductionContent } from "@/features/production/components/production-content";
import { ProductionBoardProvider } from "@/features/production/context/production-board-context";
import { PRODUCTION_URL_STATE } from "@/features/production/url-state";

// The board's client state around the screen. The filters panel starts open
// when the URL already holds a customer or a delivery date.
export function ProductionView() {
  const [{ customer, from }] = useQueryStates(PRODUCTION_URL_STATE);
  return (
    <ProductionBoardProvider defaultFiltersOpen={customer !== "" || from !== null}>
      <ProductionContent />
    </ProductionBoardProvider>
  );
}

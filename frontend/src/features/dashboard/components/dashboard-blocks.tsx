"use client";

import { useDashboard } from "@/features/dashboard/api/use-dashboard";
import type { VisibleBlocks } from "@/features/dashboard/blocks";
import { ActivityFeed } from "@/features/dashboard/components/activity-feed";
import { AttentionList } from "@/features/dashboard/components/attention-list";
import { BlankStockList } from "@/features/dashboard/components/blank-stock-list";
import { BlockLink } from "@/features/dashboard/components/block-link";
import { BlockContent, DashboardBlock } from "@/features/dashboard/components/dashboard-block";
import { KpiTiles, KpiTilesSkeleton } from "@/features/dashboard/components/kpi-tiles";
import { PlatesByDay } from "@/features/dashboard/components/plates-by-day";
import { ProductionCounts } from "@/features/dashboard/components/production-counts";

// The blocks the user may see, from one request: the KPIs across the top, then
// two columns from lg. With blocks for only one column, it takes the width.
export function DashboardBlocks({ blocks, now }: { blocks: VisibleBlocks; now: Date }) {
  const { data, isError, refetch } = useDashboard();
  const state = {
    loading: !data && !isError,
    failed: !data && isError,
    onRetry: () => void refetch(),
  };
  const main = blocks.production || blocks.attention || blocks.activity;
  const side = blocks.plates_by_day || blocks.blanks;

  return (
    <>
      {blocks.kpis > 0 && (
        <section aria-label="Indicadores de hoy">
          <BlockContent {...state} value={data?.kpis} skeleton={<KpiTilesSkeleton count={blocks.kpis} />}>
            {(kpis) => <KpiTiles kpis={kpis} />}
          </BlockContent>
        </section>
      )}
      {(main || side) && (
        <div className={main && side ? "grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : "grid"}>
          {main && (
            <div className="flex min-w-0 flex-col gap-6">
              {blocks.production && (
                <DashboardBlock
                  {...state}
                  title="Producción"
                  action={<BlockLink href="/production">Abrir tablero</BlockLink>}
                  lines={4}
                  value={data?.production}
                >
                  {(counts) => <ProductionCounts counts={counts} />}
                </DashboardBlock>
              )}
              {blocks.attention && (
                <DashboardBlock {...state} title="Requiere atención" lines={3} value={data?.attention}>
                  {(items) => <AttentionList items={items} />}
                </DashboardBlock>
              )}
              {blocks.activity && (
                <DashboardBlock {...state} title="Actividad reciente" lines={10} value={data?.activity}>
                  {(items) => <ActivityFeed items={items} now={now} />}
                </DashboardBlock>
              )}
            </div>
          )}
          {side && (
            <div className="flex min-w-0 flex-col gap-6">
              {blocks.plates_by_day && (
                <DashboardBlock
                  {...state}
                  title="Placas registradas"
                  description="Últimos 14 días"
                  lines={7}
                  value={data?.plates_by_day}
                >
                  {(days) => <PlatesByDay days={days} />}
                </DashboardBlock>
              )}
              {blocks.blanks && (
                <DashboardBlock
                  {...state}
                  title="Láminas"
                  description="Disponibles frente al mínimo"
                  action={<BlockLink href="/inventory">Ver inventario</BlockLink>}
                  lines={4}
                  value={data?.blanks}
                >
                  {(blanks) => <BlankStockList blanks={blanks} />}
                </DashboardBlock>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}

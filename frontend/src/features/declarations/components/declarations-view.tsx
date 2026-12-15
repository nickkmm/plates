"use client";

import { cn } from "cn";
import { ArrowLeftIcon } from "lucide-react";
import { useQueryStates } from "nuqs";
import { useCallback, useEffect, useRef, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { useDeclarations } from "@/features/declarations/api/use-declarations";
import { DeclarationList } from "@/features/declarations/components/declaration-list";
import { DeclarationPane } from "@/features/declarations/components/declaration-pane";
import { DeclarationsFilters } from "@/features/declarations/components/declarations-filters";
import { StageTabs } from "@/features/declarations/components/stage-tabs";
import { useDebouncedText } from "@/features/declarations/hooks/use-debounced-text";
import { DECLARATIONS_URL_STATE, declarationsUrl } from "@/features/declarations/url-state";

// /declarations: the stage tabs, the filters, the compact list on the left
// and the open declaration on the right (full width below lg, with Volver a
// la lista). Everything that defines the screen is in the URL.
export function DeclarationsView() {
  const [params, setParams] = useQueryStates(DECLARATIONS_URL_STATE);
  const commitSearch = useCallback((text: string) => void setParams({ q: text.trim() || null }), [setParams]);
  const [search, setSearch] = useDebouncedText(params.q, commitSearch);
  const list = useDeclarations({ stage: params.stage, reason: params.reason, q: params.q });
  const detailRef = useRef<HTMLDivElement>(null);
  // After the last pending one is reviewed, the pane says none is left.
  const [queueDone, setQueueDone] = useState(false);
  // Below lg only the list or the detail is shown, so the focus moves once
  // the other one has rendered: to the detail (Enter), or back to its row.
  const focusNext = useRef<"detail" | number | null>(null);

  const items = list.data?.items ?? [];
  const queue = items.filter((item) => item.stage === "to_review").map((item) => item.id);
  const open = params.declaration;
  const filtered = params.q !== "" || params.reason !== "all";

  useEffect(() => {
    const target = focusNext.current;
    if (target === null) return;
    focusNext.current = null;
    if (target === "detail") detailRef.current?.focus({ preventScroll: true });
    else document.querySelector<HTMLElement>(`[data-declaration-id="${target}"]`)?.focus();
  }, [open]);

  const select = (id: number | null) => {
    setQueueDone(false);
    void setParams({ declaration: id });
  };
  const clearFilters = () => {
    setSearch("");
    void setParams({ q: null, reason: null });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Declaraciones" description="Revisa las declaraciones juramentadas que llegan del formulario público." />
      <div className="flex flex-col gap-3">
        <StageTabs
          stage={params.stage}
          counts={list.data?.counts}
          hrefFor={(stage) => declarationsUrl("/declarations", { ...params, stage })}
          onSelect={(stage) => void setParams({ stage })}
        />
        <DeclarationsFilters
          search={search}
          onSearchChange={setSearch}
          reason={params.reason}
          onReasonChange={(reason) => void setParams({ reason })}
          onClear={clearFilters}
        />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
        <div className={cn("min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto", open !== null && "hidden lg:block")}>
          <DeclarationList
            items={items}
            selectedId={open}
            loading={list.isPending}
            error={list.error?.message ?? null}
            onRetry={() => void list.refetch()}
            filtered={filtered}
            onClearFilters={clearFilters}
            onSelect={select}
            onOpen={(id) => {
              if (id === open) detailRef.current?.focus({ preventScroll: true });
              else focusNext.current = "detail";
              select(id);
            }}
          />
        </div>
        <div
          ref={detailRef}
          tabIndex={-1}
          aria-label="Declaración abierta"
          className={cn("flex min-w-0 flex-col gap-4 outline-none", open === null && "hidden lg:flex")}
        >
          {open !== null && (
            <Button
              variant="ghost"
              className="self-start lg:hidden"
              onClick={() => {
                focusNext.current = open;
                select(null);
              }}
            >
              <ArrowLeftIcon aria-hidden="true" />
              Volver a la lista
            </Button>
          )}
          {open !== null ? (
            <DeclarationPane
              key={open}
              id={open}
              queue={queue}
              onClose={() => select(null)}
              onReviewed={(next) => {
                select(next);
                setQueueDone(next === null);
              }}
            />
          ) : (
            <EmptyState message={queueDone ? "No quedan declaraciones por revisar" : "Elige una declaración de la lista"} />
          )}
        </div>
      </div>
    </div>
  );
}

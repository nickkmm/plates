"use client";

import { cn } from "cn";
import { ArrowLeftIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { FormBanner } from "@/components/form-banner";
import { PageHeader } from "@/components/page-header";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { Button } from "@/components/ui/button";
import { DuplicateList } from "@/features/duplicates/components/duplicate-list";
import { DuplicateListSkeleton } from "@/features/duplicates/components/duplicate-list-skeleton";
import { DuplicatePane } from "@/features/duplicates/components/duplicate-pane";
import { useDuplicatesReview } from "@/features/duplicates/hooks/use-duplicates-review";

const GRID = "grid items-start gap-6 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]";

// /orders/duplicates: the flagged plates on the left and the open one beside
// its match on the right (full width below lg, with Volver a la lista).
export function DuplicatesView() {
  const { screenRef, paneRef, ...review } = useDuplicatesReview();
  const { list, items, openId, plate } = review;
  const retry = (
    <Button variant="ghost" onClick={() => void list.refetch()}>
      Reintentar
    </Button>
  );

  let content;
  if (list.isPending) {
    content = (
      <div className={GRID}>
        <DuplicateListSkeleton />
        <SkeletonBlock label="Cargando la placa" className="hidden lg:flex" />
      </div>
    );
  } else if (!list.data) {
    content = <EmptyState message={list.error.message} action={retry} />;
  } else if (items.length === 0 && !plate) {
    content = <EmptyState message="Sin posibles duplicados" />;
  } else {
    content = (
      <div className={GRID}>
        <div className={cn("flex min-w-0 flex-col gap-3 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto", openId !== null && "hidden lg:flex")}>
          {list.error && (
            <div className="flex flex-col items-start gap-2">
              <FormBanner message={list.error.message} />
              {retry}
            </div>
          )}
          <DuplicateList items={items} selectedId={openId} onSelect={review.select} onOpen={review.enter} />
        </div>
        <div
          ref={paneRef}
          tabIndex={-1}
          role="region"
          aria-label="Placa abierta"
          className={cn("flex min-w-0 flex-col gap-4 outline-none", openId === null && "hidden lg:flex")}
        >
          {openId !== null && (
            <Button variant="ghost" className="self-start lg:hidden" onClick={review.close}>
              <ArrowLeftIcon aria-hidden="true" />
              Volver a la lista
            </Button>
          )}
          {openId === null ? (
            <EmptyState message="Elige una placa de la lista" />
          ) : plate ? (
            <DuplicatePane
              key={plate.id}
              plate={plate}
              editing={review.editing}
              onEdit={review.startEdit}
              onCancelEdit={review.cancelEdit}
              act={review.act}
              saving={review.saving}
              error={review.error}
            />
          ) : (
            <EmptyState
              message="Esta placa ya no está en la revisión"
              action={
                <Button variant="ghost" onClick={review.close}>
                  Elegir otra placa
                </Button>
              }
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Posibles duplicados" description="Compara cada placa marcada con la que ya existe y decide qué hacer con ella." />
      <div ref={screenRef} tabIndex={-1} className="outline-none">
        {content}
      </div>
    </div>
  );
}

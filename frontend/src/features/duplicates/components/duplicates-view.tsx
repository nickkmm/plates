"use client";

import { cn } from "cn";
import { ArrowLeftIcon } from "lucide-react";
import { useQueryStates } from "nuqs";
import { EmptyState } from "@/components/empty-state";
import { FormBanner } from "@/components/form-banner";
import { PageHeader } from "@/components/page-header";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { Button } from "@/components/ui/button";
import { useReviewCities } from "@/features/duplicates/api/use-review-cases";
import { reviewCounts } from "@/features/duplicates/cases";
import { CasePane } from "@/features/duplicates/components/case-pane";
import { DuplicateListSkeleton } from "@/features/duplicates/components/duplicate-list-skeleton";
import { DuplicatePane } from "@/features/duplicates/components/duplicate-pane";
import { ReviewList } from "@/features/duplicates/components/review-list";
import { TypeFilter } from "@/features/duplicates/components/type-filter";
import { useCaseReview } from "@/features/duplicates/hooks/use-case-review";
import { useDuplicatesReview } from "@/features/duplicates/hooks/use-duplicates-review";
import { DUPLICATES_URL_STATE } from "@/features/duplicates/url-state";
import { usePermission } from "@/lib/auth";

const GRID = "grid items-start gap-6 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]";

export function DuplicatesView() {
  const { screenRef, paneRef, focusNext, ...review } = useDuplicatesReview();
  const cases = useCaseReview(focusNext);
  const [{ type }, setParams] = useQueryStates(DUPLICATES_URL_STATE);
  const cities = useReviewCities();
  const canManageCustomers = usePermission("customers.manage");
  const canDeleteOrders = usePermission("records.delete");
  const isOpen = review.openId !== null || cases.openKey !== null;
  const close = cases.openKey !== null ? cases.close : review.close;
  const failed = [review.list, cases.list].filter((list) => list.error);
  const retry = (
    <Button variant="ghost" onClick={() => failed.forEach((list) => void list.refetch())}>
      Reintentar
    </Button>
  );

  function openPane() {
    if (cases.openKey !== null && cases.reviewCase) {
      const { reviewCase } = cases;
      return (
        <CasePane
          key={`${reviewCase.key}|${reviewCase.fingerprint}`}
          reviewCase={reviewCase}
          cities={cities}
          canManageCustomers={canManageCustomers}
          canDeleteOrders={canDeleteOrders}
          act={cases.act}
          clearError={cases.clearError}
          saving={cases.saving}
          error={cases.error}
        />
      );
    }
    if (review.plate) {
      return (
        <DuplicatePane
          key={review.plate.id}
          plate={review.plate}
          editing={review.editing}
          onEdit={review.startEdit}
          onCancelEdit={review.cancelEdit}
          act={review.act}
          saving={review.saving}
          error={review.error}
        />
      );
    }
    if (!isOpen) return <EmptyState message="Elige un caso de la lista" />;
    return (
      <EmptyState
        message={cases.openKey !== null ? "Este caso ya no está en la revisión" : "Esta placa ya no está en la revisión"}
        action={
          <Button variant="ghost" onClick={close}>
            Elegir otro caso
          </Button>
        }
      />
    );
  }

  let content;
  if (failed.some((list) => !list.data)) {
    content = <EmptyState message={failed.find((list) => !list.data)?.error?.message ?? ""} action={retry} />;
  } else if (review.list.isPending || cases.list.isPending) {
    content = (
      <div className={GRID}>
        <DuplicateListSkeleton />
        <SkeletonBlock label="Cargando el caso" className="hidden lg:flex" />
      </div>
    );
  } else if (review.items.length + cases.items.length === 0 && !review.plate && !cases.reviewCase) {
    content = <EmptyState message="No hay nada por revisar" />;
  } else {
    content = (
      <div className={GRID}>
        <div className={cn("flex min-w-0 flex-col gap-3 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto", isOpen && "hidden lg:flex")}>
          {failed.length > 0 && (
            <div className="flex flex-col items-start gap-2">
              <FormBanner message={failed[0].error?.message ?? ""} />
              {retry}
            </div>
          )}
          <TypeFilter value={type} counts={reviewCounts(review.items.length, cases.items)} onChange={(next) => void setParams({ type: next })} />
          <ReviewList
            plates={type === null || type === "duplicate" ? review.items : []}
            cases={type === null ? cases.items : cases.items.filter((item) => item.kind === type)}
            openPlate={review.openId}
            openCase={cases.openKey}
            onSelectPlate={review.select}
            onOpenPlate={review.enter}
            onSelectCase={cases.select}
            onOpenCase={cases.enter}
          />
        </div>
        <div
          ref={paneRef}
          tabIndex={-1}
          role="region"
          aria-label={cases.openKey !== null ? "Caso abierto" : "Placa abierta"}
          className={cn("flex min-w-0 flex-col gap-4 outline-none", !isOpen && "hidden lg:flex")}
        >
          {isOpen && (
            <Button variant="ghost" className="self-start lg:hidden" onClick={close}>
              <ArrowLeftIcon aria-hidden="true" />
              Volver a la lista
            </Button>
          )}
          {openPane()}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Revisión" description="Placas repetidas y datos dudosos. Mira cada caso y decide qué hacer con él." />
      <div ref={screenRef} tabIndex={-1} className="outline-none">
        {content}
      </div>
    </div>
  );
}

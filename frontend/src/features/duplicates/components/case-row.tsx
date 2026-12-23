import { cn } from "cn";
import { StatusBadge } from "@/components/status-badge";
import { CASE_LABELS, caseDate, caseSubject, type ReviewCase } from "@/features/duplicates/cases";

type CaseRowProps = {
  reviewCase: ReviewCase;
  selected: boolean;
  onSelect: () => void;
  onOpen: () => void;
};

export function CaseRow({ reviewCase, selected, onSelect, onOpen }: CaseRowProps) {
  const date = caseDate(reviewCase);
  return (
    <button
      type="button"
      data-case-key={reviewCase.key}
      aria-current={selected ? "true" : undefined}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        onOpen();
      }}
      className={cn(
        "relative flex w-full flex-col gap-1.5 px-4 py-3 text-left text-sm hover:bg-muted focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring",
        selected && "bg-muted before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-primary",
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <StatusBadge tone="warning" label={CASE_LABELS[reviewCase.kind]} />
        {reviewCase.is_postponed && <span className="shrink-0 text-xs text-muted-foreground">Para después</span>}
      </span>
      <span className={cn("w-full break-words text-foreground", selected ? "font-semibold" : "font-medium")}>
        {reviewCase.value}
        {date && <span className="ml-2 font-normal text-muted-foreground tabular-nums">{date}</span>}
      </span>
      <span className="w-full truncate text-muted-foreground">{caseSubject(reviewCase)}</span>
    </button>
  );
}

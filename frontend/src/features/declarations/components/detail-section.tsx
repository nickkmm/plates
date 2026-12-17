import type { ReactNode } from "react";

type DetailSectionProps = {
  title: ReactNode;
  /** The section's anchor (the hold summary links to each card). */
  id?: string;
  /** A held card is outlined in the warning colour while pending. */
  highlighted?: boolean;
  action?: ReactNode;
  children: ReactNode;
};

// One block of the declaration: a heading and its content.
export function DetailSection({ title, id, highlighted = false, action, children }: DetailSectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={id ? `${id}-title` : undefined}
      className={
        highlighted
          ? "flex scroll-mt-20 flex-col gap-3 rounded-lg border-2 border-warning bg-card p-4"
          : "flex scroll-mt-20 flex-col gap-3 rounded-lg border bg-card p-4"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={id ? `${id}-title` : undefined} className="text-base font-semibold text-foreground">
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

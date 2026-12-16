import { type ReactNode, useId } from "react";

type FormSectionProps = {
  title: string;
  /** A shortcut hint or an action beside the title. */
  aside?: ReactNode;
  children: ReactNode;
};

// One part of the order form: a title and its fields, set apart by a hairline
// instead of a card.
export function FormSection({ title, aside, children }: FormSectionProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 border-t pt-6 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="text-lg font-semibold text-foreground">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

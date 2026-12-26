import type { ReactNode } from "react";

type PublicPageMessageProps = { title: string; children: ReactNode; action: ReactNode };

function focusOnMount(heading: HTMLHeadingElement | null) {
  heading?.focus();
}

export function PublicPageMessage({ title, children, action }: PublicPageMessageProps) {
  return (
    <div className="flex flex-col gap-4">
      <h1 ref={focusOnMount} tabIndex={-1} className="text-2xl leading-tight font-semibold outline-none">
        {title}
      </h1>
      <div className="flex flex-col gap-3 text-sm leading-normal break-words text-muted-foreground">{children}</div>
      <div className="mt-2 flex flex-wrap gap-2">{action}</div>
    </div>
  );
}

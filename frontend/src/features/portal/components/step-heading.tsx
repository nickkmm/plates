type StepHeadingProps = { id: string; step: number; children: string };

export function StepHeading({ id, step, children }: StepHeadingProps) {
  return (
    <h2 id={id} className="flex items-center gap-3 text-lg leading-tight font-semibold">
      <span
        aria-hidden="true"
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm text-primary-foreground tabular-nums"
      >
        {step}
      </span>
      {children}
    </h2>
  );
}

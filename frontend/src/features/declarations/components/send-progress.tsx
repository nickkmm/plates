// How the declaration is going out. The stage is announced; the percentage is
// the value of the bar.
export function SendProgress({ percent }: { percent: number | null }) {
  let stage = "Enviando tu declaración";
  if (percent === null) stage = "Preparando el envío";
  else if (percent >= 100) stage = "Registrando tu declaración";

  return (
    <div className="flex flex-col gap-1 text-sm leading-normal">
      <p className="flex justify-between gap-3">
        <span role="status">{stage}</span>
        {percent !== null && percent < 100 && (
          <span aria-hidden="true" className="tabular-nums">
            {percent} %
          </span>
        )}
      </p>
      <progress
        value={percent ?? 0}
        max={100}
        aria-label="Progreso del envío"
        className="h-2 w-full appearance-none overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
      />
    </div>
  );
}

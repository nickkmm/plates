import { errorIdOf } from "@/components/form-field";
import { platesLabel } from "@/features/portal/schemas";

type RangeTotalProps = { id: string; quantity: string; error?: string };

export function RangeTotal({ id, quantity, error }: RangeTotalProps) {
  return (
    <div className="flex flex-col gap-2">
      <p id={`${id}-label`} className="text-sm leading-none font-medium">
        Total del rango
      </p>
      <output
        id={id}
        tabIndex={-1}
        aria-labelledby={`${id}-label`}
        aria-describedby={error ? errorIdOf(id) : undefined}
        className="flex min-h-11 items-center text-lg font-semibold tabular-nums outline-none"
      >
        {platesLabel(Number(quantity))}
      </output>
      {error && (
        <p id={errorIdOf(id)} className="text-sm leading-normal text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

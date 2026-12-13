import { EmptyState } from "@/components/empty-state";
import { Plate } from "@/components/plate";
import { SkeletonText } from "@/components/skeleton-variants";
import { Button } from "@/components/ui/button";
import type { OwnershipCard } from "@/features/customers/schemas";

type OwnershipCardsProps = {
  cards: OwnershipCard[];
  loading?: boolean;
  /** The load error's message, with a retry. */
  error?: string | null;
  onRetry?: () => void;
};

const HEADERS = ["Licencia", "Placa", "Tipo de vehículo", "Matriculado en", "Marca"];

// The customer's ownership cards, read only, under the edit form.
export function OwnershipCards({ cards, loading = false, error = null, onRetry }: OwnershipCardsProps) {
  return (
    <section aria-labelledby="ownership-cards-title" className="flex flex-col gap-3">
      <h3 id="ownership-cards-title" className="text-base font-semibold text-foreground">
        Tarjetas de propiedad
      </h3>
      {error ? (
        <div className="rounded-lg border">
          <EmptyState
            message={error}
            action={
              <Button variant="ghost" onClick={onRetry}>
                Reintentar
              </Button>
            }
          />
        </div>
      ) : loading ? (
        <SkeletonText lines={3} label="Cargando tarjetas de propiedad" />
      ) : cards.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin tarjetas de propiedad</p>
      ) : (
        <div role="group" aria-label="Tarjetas de propiedad" tabIndex={0} className="overflow-x-auto rounded-lg border outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                {HEADERS.map((header) => (
                  <th key={header} scope="col" className="h-10 px-3 text-left font-semibold whitespace-nowrap">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cards.map((card) => (
                <tr key={card.id} className="border-b last:border-0">
                  <td className="h-11 px-3 whitespace-nowrap">{card.transit_license}</td>
                  <td className="h-11 px-3 whitespace-nowrap">
                    {/* The API has no plate type: the neutral style. */}
                    <Plate number={card.plate_number} type="" />
                  </td>
                  <td className="h-11 px-3 whitespace-nowrap">{card.vehicle_type ?? ""}</td>
                  <td className="h-11 px-3 whitespace-nowrap">{card.registered_in ?? ""}</td>
                  <td className="h-11 px-3 whitespace-nowrap">{card.vehicle_brand ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

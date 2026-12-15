import { type DeclarationCard, flagLabel, plural } from "@/features/declarations/schemas";

type HoldSummaryProps = {
  cards: readonly DeclarationCard[];
  /** The anchor of card N's section. */
  cardAnchor: (number: number) => string;
};

// While pending: which cards hold the declaration and why, each a link to
// its section.
export function HoldSummary({ cards, cardAnchor }: HoldSummaryProps) {
  const flagged = cards.filter((card) => card.review_flags.length > 0);
  if (flagged.length === 0) return null;
  return (
    <section aria-labelledby="hold-summary-title" className="flex flex-col gap-2 rounded-lg border border-warning bg-warning-tint p-4">
      <h3 id="hold-summary-title" className="text-base font-semibold text-foreground">
        Retenida por {flagged.length} de {plural(cards.length, "tarjeta", "tarjetas")}
      </h3>
      <ul className="flex flex-col text-sm text-foreground">
        {flagged.map((card) => (
          <li key={card.id}>
            <a
              href={`#${cardAnchor(card.number)}`}
              className="inline-flex min-h-11 items-center rounded-sm font-medium underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Tarjeta {card.number}, placa {card.plate_number}
            </a>
            : {card.review_flags.map(flagLabel).join(", ")}
          </li>
        ))}
      </ul>
    </section>
  );
}

import type { ReactNode } from "react";
import { FormBanner } from "@/components/form-banner";
import { CardSection } from "@/features/declarations/components/card-section";
import { DeclarationFacts } from "@/features/declarations/components/declaration-facts";
import { DeclarationHeader } from "@/features/declarations/components/declaration-header";
import { FilesSection } from "@/features/declarations/components/files-section";
import { HoldSummary } from "@/features/declarations/components/hold-summary";
import { NotarizationSection } from "@/features/declarations/components/notarization-section";
import { OrderBlock } from "@/features/declarations/components/order-block";
import { ReviewResultSection } from "@/features/declarations/components/review-result-section";
import type { Declaration } from "@/features/declarations/schemas";

type DeclarationDetailProps = {
  declaration: Declaration;
  /** customers.manage: customer and gestor names link to /customers. */
  canOpenCustomers: boolean;
  /** The one message no field owns (a 409, a network error). */
  banner?: string | null;
  /** The review bar, while pending. */
  review?: ReactNode;
  reassignIds: ReadonlySet<number>;
  onReassignChange: (cardId: number, checked: boolean) => void;
  onNotarizedChange: (notarized: boolean) => void;
  /** A change is being saved. */
  saving: boolean;
};

const anchor = (id: number) => (number: number) => `declaration-${id}-card-${number}`;

// Everything about one declaration, as the reviewer reads it: the header,
// the review or the order step, the hold summary, the declared data, the
// files, each card and the review result.
export function DeclarationDetail({ declaration, canOpenCustomers, banner, review, reassignIds, onReassignChange, onNotarizedChange, saving }: DeclarationDetailProps) {
  const pending = declaration.status === "pending_review";
  const cardAnchor = anchor(declaration.id);
  return (
    <div className="flex flex-col gap-4">
      <DeclarationHeader declaration={declaration} />
      {banner && <FormBanner message={banner} />}
      {pending && review}
      <OrderBlock declaration={declaration} />
      <NotarizationSection declaration={declaration} onNotarizedChange={onNotarizedChange} saving={saving} />
      {pending && <HoldSummary cards={declaration.cards} cardAnchor={cardAnchor} />}
      <DeclarationFacts declaration={declaration} canOpenCustomers={canOpenCustomers} />
      <FilesSection declaration={declaration} />
      {declaration.cards.map((card) => (
        <CardSection
          key={card.id}
          card={card}
          total={declaration.cards.length}
          anchor={cardAnchor(card.number)}
          pending={pending}
          gestor={declaration.acting_as === "GESTOR"}
          canOpenCustomers={canOpenCustomers}
          reassign={
            card.can_reassign
              ? { checked: reassignIds.has(card.id), onChange: (checked) => onReassignChange(card.id, checked), disabled: saving }
              : undefined
          }
        />
      ))}
      {!pending && <ReviewResultSection declaration={declaration} />}
    </div>
  );
}

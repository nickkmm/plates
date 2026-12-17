import { StatusBadge, type StatusTone } from "@/components/status-badge";
import { PanelSection } from "@/features/orders/components/panel-section";
import { DECLARATION_STATUS_LABELS, type OrderDeclaration } from "@/features/orders/schemas";
import { AppLink } from "@/features/shell";

const TONES: Record<string, StatusTone> = { pending_review: "warning", approved: "success", rejected: "danger" };

type OrderDeclarationsSectionProps = {
  declarations: OrderDeclaration[];
  /** Links the declaration on /declarations, which needs declarations.review. */
  canReview: boolean;
};

// The declarations linked to the order; hidden when there are none.
export function OrderDeclarationsSection({ declarations, canReview }: OrderDeclarationsSectionProps) {
  if (declarations.length === 0) return null;
  return (
    <PanelSection title="Declaración">
      <ul className="flex flex-col gap-2">
        {declarations.map((declaration) => {
          const name = `Declaración ${declaration.id}`;
          return (
            <li key={declaration.id} className="flex flex-wrap items-center gap-2 text-sm">
              {canReview ? (
                <AppLink
                  href={`/declarations?declaration=${declaration.id}`}
                  className="inline-flex min-h-11 items-center font-semibold text-info underline underline-offset-4"
                >
                  {name}
                </AppLink>
              ) : (
                <span className="text-foreground">{name}</span>
              )}
              <StatusBadge
                tone={TONES[declaration.status] ?? "neutral"}
                label={DECLARATION_STATUS_LABELS[declaration.status] ?? declaration.status}
              />
            </li>
          );
        })}
      </ul>
    </PanelSection>
  );
}

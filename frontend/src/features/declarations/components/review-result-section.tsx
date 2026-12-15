import { DetailSection } from "@/features/declarations/components/detail-section";
import { FactList } from "@/features/declarations/components/fact-list";
import type { Declaration } from "@/features/declarations/schemas";
import { formatDateTime } from "@/lib/format";

// Once reviewed: when, by whom and the note.
export function ReviewResultSection({ declaration }: { declaration: Declaration }) {
  return (
    <DetailSection title="Resultado de la revisión">
      <FactList
        facts={[
          { label: "Revisada el", value: declaration.reviewed_at && formatDateTime(declaration.reviewed_at) },
          { label: "Revisada por", value: declaration.reviewed_by },
          { label: "Nota", value: declaration.review_note },
        ]}
      />
    </DetailSection>
  );
}

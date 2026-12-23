"use client";

import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { Button } from "@/components/ui/button";
import { useDeclaration } from "@/features/declarations/api/use-declaration";
import { useReviewDeclaration } from "@/features/declarations/api/use-review-declaration";
import { useSetNotarized } from "@/features/declarations/api/use-set-notarized";
import { DeclarationDetail } from "@/features/declarations/components/declaration-detail";
import { RepeatedDocumentDialog } from "@/features/declarations/components/repeated-document-dialog";
import { ReviewBar } from "@/features/declarations/components/review-bar";
import { ReviewDraftProvider, useReviewDraft, useReviewDraftActions } from "@/features/declarations/context/review-draft-context";
import { useReviewShortcuts } from "@/features/declarations/hooks/use-review-shortcuts";
import { type CustomerChoice, nextPendingId, type RepeatedDocument, type RepeatedDocumentAnswer, repeatedDocumentOf } from "@/features/declarations/schemas";
import { ApiError } from "@/lib/api/errors";
import { usePermission } from "@/lib/auth";

type DeclarationPaneProps = {
  id: number;
  /** The to_review ids of the list on screen, for the auto-advance. */
  queue: readonly number[];
  /** After a review: the declaration to open next, or null when none is left. */
  onReviewed: (next: number | null) => void;
  onClose: () => void;
};

// The open declaration (?declaration=<id>), its review and its notarized
// mark. Keyed by id, so each declaration starts with a clean draft.
export function DeclarationPane(props: DeclarationPaneProps) {
  return (
    <ReviewDraftProvider>
      <PaneContent {...props} />
    </ReviewDraftProvider>
  );
}

function PaneContent({ id, queue, onReviewed, onClose }: DeclarationPaneProps) {
  const detail = useDeclaration(id);
  const review = useReviewDeclaration();
  const notarize = useSetNotarized();
  const canOpenCustomers = usePermission("customers.manage");
  const { note, reassignIds } = useReviewDraft();
  const { setNote, setReassign } = useReviewDraftActions();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [question, setQuestion] = useState<{ repeated: RepeatedDocument; answered: CustomerChoice[] } | null>(null);

  const declaration = detail.data;
  const saving = review.isPending || notarize.isPending;
  const pending = declaration?.status === "pending_review";

  function approve(customerChoices: CustomerChoice[] = []) {
    if (saving) return;
    const snapshot = [...queue];
    review.mutate(
      { id, status: "approved", note, reassignCardIds: [...reassignIds], customerChoices },
      {
        onSuccess: () => {
          setQuestion(null);
          onReviewed(nextPendingId(snapshot, id));
        },
        onError: (error) => {
          const repeated = repeatedDocumentOf(error);
          setQuestion(repeated && { repeated, answered: customerChoices });
        },
      },
    );
  }

  function answerQuestion(answer: RepeatedDocumentAnswer) {
    if (!question) return;
    approve([...question.answered, { ...question.repeated.person, ...answer }]);
  }

  function cancelQuestion() {
    setQuestion(null);
    review.reset();
  }

  function reject(reason: string) {
    const snapshot = [...queue];
    review.mutate(
      { id, status: "rejected", note: reason },
      {
        onSuccess: () => {
          setRejectOpen(false);
          onReviewed(nextPendingId(snapshot, id));
        },
        // Only a reason error stays in the dialog; the banner shows the rest.
        onError: (error) => {
          if (!error.fields?.note) setRejectOpen(false);
        },
      },
    );
  }

  useReviewShortcuts({ enabled: pending && !saving && !rejectOpen && !question, onApprove: () => approve(), onReject: () => setRejectOpen(true) });

  if (!declaration) {
    if (detail.error instanceof ApiError && detail.error.status === 404) {
      return <EmptyState message="No encontramos esta declaración" action={<Button variant="ghost" onClick={onClose}>Cerrar</Button>} />;
    }
    if (detail.error) {
      return (
        <EmptyState
          message={detail.error.message}
          action={<Button variant="ghost" onClick={() => void detail.refetch()}>Reintentar</Button>}
        />
      );
    }
    return <SkeletonBlock label="Cargando declaración" />;
  }

  const error = review.error ?? notarize.error;
  const noteError = review.error?.fields?.note;
  return (
    <DeclarationDetail
      declaration={declaration}
      canOpenCustomers={canOpenCustomers}
      banner={error && !noteError && !question ? error.message : null}
      saving={saving}
      reassignIds={reassignIds}
      onReassignChange={setReassign}
      onNotarizedChange={(notarized) => notarize.mutate({ id, notarized })}
      review={
        <>
          <ReviewBar
            declarationId={id}
            note={note}
            onNoteChange={setNote}
            onApprove={() => approve()}
            rejectOpen={rejectOpen}
            onRejectOpenChange={setRejectOpen}
            onReject={reject}
            saving={saving}
            rejectNoteError={noteError}
          />
          <RepeatedDocumentDialog
            repeated={question?.repeated ?? null}
            saving={saving}
            onCancel={cancelQuestion}
            onAnswer={answerQuestion}
          />
        </>
      }
    />
  );
}

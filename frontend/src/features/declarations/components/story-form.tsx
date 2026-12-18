import { type ComponentType, type ReactNode, useEffect, useState } from "react";
import { requiredPhotos } from "@/features/declarations/attachments";
import { FORM_OPTIONS } from "@/features/declarations/components/story-fixtures";
import { useAttachmentActions } from "@/features/declarations/context/attachments-context";
import {
  DeclarationFormProvider,
  useDeclarationForm,
  useDeclarationProgress,
} from "@/features/declarations/context/declaration-form-context";
import { SAVED_DRAFT_KEY, serializeDraft } from "@/features/declarations/saved-draft";
import type { DeclarationFormValues } from "@/features/declarations/schemas";

type StoryFormProps = {
  /** What was typed before; empty by default. */
  values?: DeclarationFormValues;
  /** Validates every field on arrival, as a press of Siguiente does. */
  showErrors?: boolean;
  /** Fills every photo slot. */
  withPhotos?: boolean;
  /** Ticks "Perdí mis placas" on these card indices. */
  platesLost?: number[];
  /** Accepts the declaration and draws a signature. */
  signed?: boolean;
  /** Presses Siguiente on this step: its missing photos or signature are marked. */
  check?: "photos" | "signature";
  /** A problem of the first step that no field owns. */
  banner?: string;
};

// A drawn picture, as a file a phone would give.
function drawnFile(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) draw(context);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? new Blob()), "image/png"));
}

const storyPhoto = () =>
  drawnFile(640, 400, (context) => {
    context.fillStyle = "#dfe7ef";
    context.fillRect(0, 0, 640, 400);
    context.fillStyle = "#334";
    context.font = "36px sans-serif";
    context.fillText("TARJETA DE PROPIEDAD", 80, 120);
  });

const storySignature = () =>
  drawnFile(600, 200, (context) => {
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(40, 140);
    context.bezierCurveTo(140, 20, 220, 200, 320, 90);
    context.bezierCurveTo(380, 30, 460, 170, 560, 80);
    context.stroke();
  });

function PresetAttachments({ withPhotos, platesLost = [], signed, check, banner }: StoryFormProps) {
  const { getValues } = useDeclarationForm();
  const { setBanners } = useDeclarationProgress();
  const attachments = useAttachmentActions();
  useEffect(() => {
    if (banner) setBanners({ data: banner });
    const indices = getValues("cards").map((card) => card.index);
    platesLost.forEach((index) => attachments.setPlatesLost(index, true));
    const keys = withPhotos ? requiredPhotos(indices, new Set(platesLost)) : [];
    keys.forEach((key) =>
      void storyPhoto().then((blob) => attachments.choosePhoto(key, new File([blob], "foto.png", { type: "image/png" }))),
    );
    if (signed) {
      attachments.acceptTerms(true);
      void attachments.saveSignature(storySignature());
    }
    if (check) {
      // The photos are chosen after a drawing; wait for them before checking.
      void new Promise((resolve) => setTimeout(resolve, 300))
        .then(() => attachments.settled())
        .then(() => (check === "photos" ? attachments.checkPhotos(indices) : attachments.checkSignature()));
    }
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

function ValidateAll() {
  const { trigger } = useDeclarationForm();
  useEffect(() => void trigger(), [trigger]);
  return null;
}

function StoryForm({ values, showErrors, children, ...preset }: StoryFormProps & { children: ReactNode }) {
  // The provider starts from the draft saved on the device.
  useState(() => {
    const draft = values ? serializeDraft(values) : null;
    if (draft) window.localStorage.setItem(SAVED_DRAFT_KEY, draft);
    else window.localStorage.removeItem(SAVED_DRAFT_KEY);
  });

  return (
    <DeclarationFormProvider rules={FORM_OPTIONS}>
      {children}
      {showErrors && <ValidateAll />}
      <PresetAttachments {...preset} />
    </DeclarationFormProvider>
  );
}

/** A decorator: the story inside the form, in the width of the page. */
export function withForm(props: StoryFormProps = {}) {
  return function StoryInForm(Story: ComponentType) {
    return (
      <StoryForm {...props}>
        <div className="flex max-w-2xl flex-col gap-6">
          <Story />
        </div>
      </StoryForm>
    );
  };
}

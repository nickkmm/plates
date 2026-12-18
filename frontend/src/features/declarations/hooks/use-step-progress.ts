import { useCallback, useEffect, useMemo, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import {
  ATTACHMENT_MESSAGES,
  type AttachmentKey,
  type AttachmentStore,
  requiredPhotos,
  SIGNATURE_STEP_KEYS,
} from "@/features/declarations/attachments";
import type { DeclarationFormValues } from "@/features/declarations/schemas";
import type { DeclarationFormError } from "@/features/declarations/server-errors";
import {
  type DeclarationField,
  type ErrorField,
  isAttachmentKey,
  STEPS,
  stepFields,
  stepPosition,
  type StepId,
} from "@/features/declarations/steps";

export type Banners = Partial<Record<StepId, string>>;

export type DeclarationProgress = {
  step: StepId;
  /** Grows on every change of step: the new step's heading takes the focus. */
  visit: number;
  /** Grows when the form is erased: the fields are mounted again, empty. */
  erasures: number;
  /** The field that takes the focus on arriving at the step, instead of its heading. */
  focusTarget: ErrorField | null;
  /** The problem of each step that no field owns. */
  banners: Banners;
  /** Opens the next step when this one is valid; otherwise focuses its first bad field. */
  next: () => Promise<void>;
  back: () => void;
  openStep: (step: StepId) => void;
  setBanners: (banners: Banners) => void;
  /** Puts each server error in its place and opens the earliest step that has one. */
  showErrors: (errors: readonly DeclarationFormError[]) => void;
  /** Back to the first step, with the fields mounted again. */
  restart: () => void;
};

type Form = Pick<
  UseFormReturn<DeclarationFormValues>,
  "getValues" | "setValue" | "setError" | "trigger" | "getFieldState" | "setFocus"
>;

const START = { position: 0, visit: 0, erasures: 0, focus: null as ErrorField | null };

// The step on screen: how to move, and what each one needs to go on.
export function useStepProgress(form: Form, attachments: AttachmentStore): DeclarationProgress {
  const { getValues, setValue, setError, trigger, getFieldState, setFocus } = form;
  const [{ position, visit, erasures, focus }, setProgress] = useState(START);
  const [banners, setBanners] = useState<Banners>({});

  const focusField = useCallback(
    (field: ErrorField) => {
      if (!isAttachmentKey(field)) return setFocus(field);
      const element = document.getElementById(field);
      element?.focus({ preventScroll: true });
      // Centered, so the message under it is clear of the buttons at the bottom.
      element?.scrollIntoView({ block: "center" });
    },
    [setFocus],
  );

  // Runs after the new step's own effects, so a bad field wins over its heading.
  useEffect(() => {
    if (focus) focusField(focus);
  }, [visit, focus, focusField]);

  /** As if it had been left: its error then goes as soon as it is fixed. */
  const touch = useCallback(
    (field: DeclarationField) => setValue(field, getValues(field), { shouldTouch: true }),
    [setValue, getValues],
  );

  const firstBadField = useCallback(
    async (step: StepId): Promise<ErrorField | null> => {
      const cards = getValues("cards");
      if (step === "photos" || step === "signature") {
        await attachments.settled();
        return step === "photos"
          ? attachments.checkPhotos(cards.map((card) => card.index))
          : attachments.checkSignature();
      }
      const fields = stepFields(step, cards.length);
      if (await trigger(fields)) return null;
      fields.forEach(touch);
      return fields.find((field) => getFieldState(field).invalid) ?? fields[0];
    },
    [attachments, getValues, trigger, touch, getFieldState],
  );

  const move = useCallback((target: number, field: ErrorField | null = null) => {
    setProgress((current) => ({ ...current, position: target, visit: current.visit + 1, focus: field }));
  }, []);

  const restart = useCallback(() => {
    setBanners({});
    setProgress((current) => ({ ...START, visit: current.visit + 1, erasures: current.erasures + 1 }));
  }, []);

  const showErrors = useCallback(
    (errors: readonly DeclarationFormError[]) => {
      const refused: Partial<Record<AttachmentKey, string>> = {};
      for (const { field, message } of errors) {
        if (!field) continue;
        if (isAttachmentKey(field)) refused[field] = message;
        else {
          touch(field);
          setError(field, { type: "server", message });
        }
      }
      attachments.refuse(refused);

      const opened = Math.min(stepPosition("confirmation"), ...errors.flatMap(({ step }) => (step ? stepPosition(step) : [])));
      const openedStep = STEPS[opened].id;
      const general: Banners = {};
      for (const { step, field, message } of errors) {
        const place = step ?? openedStep;
        if (!field) general[place] = general[place] ? `${general[place]} ${message}` : message;
      }
      setBanners(general);

      const cards = getValues("cards");
      const order: ErrorField[] = [
        ...stepFields(openedStep, cards.length),
        ...requiredPhotos(cards.map((card) => card.index), attachments.getState().platesLost),
        ...SIGNATURE_STEP_KEYS,
      ];
      const owned = errors.filter((error) => error.step === openedStep).map((error) => error.field);
      const first = order.find((field) => owned.includes(field)) ?? null;
      if (opened !== stepPosition("confirmation")) move(opened, first);
    },
    [attachments, getValues, touch, setError, move],
  );

  return useMemo(() => {
    const step = STEPS[position].id;
    return {
      step,
      visit,
      erasures,
      focusTarget: focus,
      banners,
      setBanners,
      showErrors,
      next: async () => {
        const bad = await firstBadField(step);
        if (bad) return focusField(bad);
        const tooHeavy = step === "photos" && attachments.tooHeavy();
        setBanners((current) => ({ ...current, [step]: tooHeavy ? ATTACHMENT_MESSAGES.too_heavy : undefined }));
        if (tooHeavy) return;
        // The photos can take a moment: the customer may have moved meanwhile.
        setProgress((current) =>
          current.visit === visit
            ? { ...current, position: position + 1, visit: visit + 1, focus: null }
            : current,
        );
      },
      back: () => move(position - 1),
      openStep: (target) => move(stepPosition(target)),
      restart,
    };
  }, [position, visit, erasures, focus, banners, showErrors, firstBadField, focusField, attachments, move, restart]);
}

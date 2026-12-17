"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
import { createDraftStore, readDraft } from "@/features/declarations/saved-draft";
import {
  type DeclarationFormValues,
  type DeclarationRules,
  declarationFormSchema,
  emptyFormValues,
} from "@/features/declarations/schemas";
import { STEPS, stepFields, type StepId } from "@/features/declarations/steps";

type DeclarationForm = Pick<
  UseFormReturn<DeclarationFormValues>,
  "control" | "getValues" | "setValue" | "trigger"
> & {
  /** Removes the draft saved on the device and keeps the form: for after a submission. */
  clearSavedDraft: () => void;
  /** Removes the saved draft, empties the form with its consents and goes back to Datos. */
  eraseAll: () => void;
};

type DeclarationProgress = {
  step: StepId;
  /** Grows on every change of step: the new step's heading takes the focus. */
  visit: number;
  /** Grows when the form is erased: the fields are mounted again, empty. */
  erasures: number;
  /** Opens the next step when this one is valid; otherwise focuses its first bad field. */
  next: () => Promise<void>;
  back: () => void;
};

const FormContext = createContext<DeclarationForm | null>(null);
const ProgressContext = createContext<DeclarationProgress | null>(null);

type DeclarationFormProviderProps = { rules: DeclarationRules; children: ReactNode };

// The public form's state across its steps. The fields subscribe one by one
// through `control`, so a keystroke renders only its own field. The options
// stay in TanStack Query: here they only feed the validation.
export function DeclarationFormProvider({ rules, children }: DeclarationFormProviderProps) {
  const [initialValues] = useState(() => readDraft(rules) ?? emptyFormValues());
  const [draftStore] = useState(() => createDraftStore(initialValues));
  const [progress, setProgress] = useState({ position: 0, visit: 0, erasures: 0 });

  const resolver = useMemo(() => zodResolver(declarationFormSchema(rules)), [rules]);
  const { control, getValues, setValue, trigger, setFocus, getFieldState, reset, subscribe } =
    useForm<DeclarationFormValues>({
      resolver,
      // Validate a field when it first loses focus, then on every change.
      mode: "onTouched",
      defaultValues: initialValues,
    });

  useEffect(
    () => subscribe({ formState: { values: true }, callback: () => draftStore.save(getValues()) }),
    [subscribe, getValues, draftStore],
  );

  const form = useMemo<DeclarationForm>(
    () => ({
      control,
      getValues,
      setValue,
      trigger,
      clearSavedDraft: () => draftStore.clear(getValues()),
      eraseAll: () => {
        reset(emptyFormValues());
        draftStore.clear(getValues());
        setProgress((current) => ({ position: 0, visit: current.visit + 1, erasures: current.erasures + 1 }));
      },
    }),
    [control, getValues, setValue, trigger, reset, draftStore],
  );

  const { position, visit, erasures } = progress;
  const goTo = useCallback((target: number) => {
    setProgress((current) => ({ ...current, position: target, visit: current.visit + 1 }));
  }, []);

  const progressValue = useMemo<DeclarationProgress>(() => {
    const step = STEPS[position].id;
    return {
      step,
      visit,
      erasures,
      next: async () => {
        const fields = stepFields(step, getValues("cards").length);
        if (await trigger(fields)) return goTo(position + 1);
        // As if each had been left: its error now goes as soon as it is fixed.
        for (const field of fields) setValue(field, getValues(field), { shouldTouch: true });
        const firstBad = fields.find((field) => getFieldState(field).invalid);
        if (firstBad) setFocus(firstBad);
      },
      back: () => goTo(position - 1),
    };
  }, [position, visit, erasures, getValues, setValue, trigger, getFieldState, setFocus, goTo]);

  return (
    <FormContext value={form}>
      <ProgressContext value={progressValue}>{children}</ProgressContext>
    </FormContext>
  );
}

export function useDeclarationForm(): DeclarationForm {
  const context = useContext(FormContext);
  if (!context) throw new Error("useDeclarationForm must be used inside DeclarationFormProvider");
  return context;
}

export function useDeclarationProgress(): DeclarationProgress {
  const context = useContext(ProgressContext);
  if (!context) throw new Error("useDeclarationProgress must be used inside DeclarationFormProvider");
  return context;
}

"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
import { AttachmentsProvider, useAttachmentActions } from "@/features/declarations/context/attachments-context";
import { type DeclarationProgress, useStepProgress } from "@/features/declarations/hooks/use-step-progress";
import { createDraftStore, readDraft } from "@/features/declarations/saved-draft";
import {
  type DeclarationFormValues,
  type DeclarationRules,
  declarationFormSchema,
  emptyFormValues,
} from "@/features/declarations/schemas";

type DeclarationForm = Pick<
  UseFormReturn<DeclarationFormValues>,
  "control" | "getValues" | "setValue" | "trigger"
> & {
  /** Empties the whole form, on the device and in memory, and goes back to Datos. */
  eraseAll: () => void;
};

const FormContext = createContext<DeclarationForm | null>(null);
const ProgressContext = createContext<DeclarationProgress | null>(null);

type DeclarationFormProviderProps = { rules: DeclarationRules; children: ReactNode };

// The public form's state across its steps. The fields subscribe one by one
// through `control`, so a keystroke renders only its own field. The options
// stay in TanStack Query: here they only feed the validation.
function FormStateProvider({ rules, children }: DeclarationFormProviderProps) {
  const attachments = useAttachmentActions();
  const [initialValues] = useState(() => readDraft(rules) ?? emptyFormValues());
  const [draftStore] = useState(() => createDraftStore(initialValues));

  const resolver = useMemo(() => zodResolver(declarationFormSchema(rules)), [rules]);
  const { control, getValues, setValue, setError, trigger, setFocus, getFieldState, reset, subscribe } =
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

  const progress = useStepProgress({ getValues, setValue, setError, trigger, getFieldState, setFocus }, attachments);
  const { restart } = progress;

  const form = useMemo<DeclarationForm>(
    () => ({
      control,
      getValues,
      setValue,
      trigger,
      eraseAll: () => {
        reset(emptyFormValues());
        draftStore.clear(getValues());
        attachments.clear();
        restart();
      },
    }),
    [control, getValues, setValue, trigger, reset, draftStore, attachments, restart],
  );

  return (
    <FormContext value={form}>
      <ProgressContext value={progress}>{children}</ProgressContext>
    </FormContext>
  );
}

export function DeclarationFormProvider(props: DeclarationFormProviderProps) {
  return (
    <AttachmentsProvider>
      <FormStateProvider {...props} />
    </AttachmentsProvider>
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

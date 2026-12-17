import { type ComponentType, type ReactNode, useEffect, useState } from "react";
import { FORM_OPTIONS } from "@/features/declarations/components/story-fixtures";
import {
  DeclarationFormProvider,
  useDeclarationForm,
} from "@/features/declarations/context/declaration-form-context";
import { SAVED_DRAFT_KEY, serializeDraft } from "@/features/declarations/saved-draft";
import type { DeclarationFormValues } from "@/features/declarations/schemas";

type StoryFormProps = {
  /** What was typed before; empty by default. */
  values?: DeclarationFormValues;
  /** Validates every field on arrival, as a press of Siguiente does. */
  showErrors?: boolean;
};

function ValidateAll() {
  const { trigger } = useDeclarationForm();
  useEffect(() => void trigger(), [trigger]);
  return null;
}

function StoryForm({ values, showErrors, children }: StoryFormProps & { children: ReactNode }) {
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

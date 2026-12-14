"use client";

import { useId, useState } from "react";
import { SidePanel } from "@/components/side-panel";
import { toastSuccess } from "@/components/toast";
import { useCreateBlankPreparation } from "@/features/inventory/api/use-create-blank-preparation";
import { BlankPreparationForm } from "@/features/inventory/components/blank-preparation-form";
import { BlankPreparationFormFooter } from "@/features/inventory/components/blank-preparation-form-footer";
import type { BlankPreparationCreate } from "@/features/inventory/schemas";

type BlankPreparationPanelProps = { open: boolean; onClose: () => void; categories: readonly string[] };

// The side panel that records an Alistamiento. A save closes it and starts
// the next form empty; a failed one keeps what was typed.
export function BlankPreparationPanel({ open, onClose, categories }: BlankPreparationPanelProps) {
  const formId = useId();
  const create = useCreateBlankPreparation();
  // A new key mounts an empty form after each save.
  const [formKey, setFormKey] = useState(0);

  function close() {
    create.reset();
    onClose();
  }

  function save(body: BlankPreparationCreate) {
    create.mutate(body, {
      onSuccess: () => {
        toastSuccess("Alistamiento registrado");
        setFormKey((key) => key + 1);
        create.reset();
        onClose();
      },
    });
  }

  return (
    <SidePanel
      open={open}
      onOpenChange={(next) => !next && close()}
      title="Registrar alistamiento"
      footer={<BlankPreparationFormFooter formId={formId} pending={create.isPending} onCancel={close} />}
    >
      <BlankPreparationForm
        key={formKey}
        formId={formId}
        categories={categories}
        onSubmit={save}
        error={create.error}
        pending={create.isPending}
      />
    </SidePanel>
  );
}

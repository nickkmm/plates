"use client";

import { type FormEvent, useState } from "react";
import { describedByOf, FormField } from "@/components/form-field";
import { PlateInput } from "@/components/plate-input";
import { Button } from "@/components/ui/button";

const FIELD_ID = "sent-plate";
const HINT = "Escribe la placa completa. De un rango, la primera o la última.";

type PlateSearchProps = { plate: string; onSearch: (plate: string) => void };

export function PlateSearch({ plate, onSearch }: PlateSearchProps) {
  const [typed, setTyped] = useState({ text: plate, searched: plate });
  const text = typed.searched === plate ? typed.text : plate;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setTyped({ text, searched: text });
    onSearch(text);
  }

  return (
    <form role="search" aria-label="Buscar por placa" onSubmit={handleSubmit}>
      <FormField id={FIELD_ID} label="Placa" hint={HINT}>
        <div className="flex flex-wrap items-center gap-2">
          <PlateInput
            id={FIELD_ID}
            value={text}
            preview={false}
            onChange={(value) => setTyped({ text: value, searched: plate })}
            aria-describedby={describedByOf(FIELD_ID, undefined, HINT)}
          />
          <Button type="submit">Buscar</Button>
          {plate && (
            <Button type="button" variant="ghost" onClick={() => onSearch("")}>
              Ver todos
            </Button>
          )}
        </div>
      </FormField>
    </form>
  );
}

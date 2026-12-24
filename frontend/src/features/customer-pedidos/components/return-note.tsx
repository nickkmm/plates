type ReturnNoteProps = { note: string; current: boolean };

export function ReturnNote({ note, current }: ReturnNoteProps) {
  return (
    <section className="flex flex-col gap-1 rounded-lg border bg-card p-4 text-sm">
      <h3 className="font-semibold text-foreground">
        {current ? "Lo que el cliente debe corregir" : "Lo que se le pidió corregir antes"}
      </h3>
      <p className="break-words whitespace-pre-line text-foreground">{note}</p>
    </section>
  );
}

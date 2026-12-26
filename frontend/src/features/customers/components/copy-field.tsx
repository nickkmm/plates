import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type CopyFieldProps = { id: string; label: string; value: string; onCopy: () => void };

export function CopyField({ id, label, value, onCopy }: CopyFieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input id={id} readOnly value={value} className="h-11 min-w-0 flex-1 bg-background font-mono" />
        <Button variant="ghost" aria-label={`Copiar ${label.toLowerCase()}`} onClick={onCopy} className="bg-background">
          Copiar
        </Button>
      </div>
    </div>
  );
}

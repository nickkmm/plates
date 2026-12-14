import type { Ref } from "react";
import { errorIdOf } from "@/components/form-field";
import { Checkbox } from "@/components/ui/checkbox";
import type { PermissionGroup } from "@/features/roles/schemas";

type PermissionGroupsProps = {
  /** The group's id; its error is `<id>-error`. */
  id: string;
  groups: readonly PermissionGroup[];
  /** The checked permission codes. */
  value: readonly string[];
  onChange: (value: string[]) => void;
  onBlur?: () => void;
  error?: string;
  disabled?: boolean;
  /** React Hook Form's field ref: focusing it on an error focuses the group. */
  ref?: Ref<HTMLFieldSetElement>;
};

// The Permisos checkbox group: one fieldset per sidebar group, one full-width
// row per permission labelled with its label (never its code), and the
// group's error under it.
export function PermissionGroups({ id, groups, value, onChange, onBlur, error, disabled = false, ref }: PermissionGroupsProps) {
  function toggle(code: string, checked: boolean) {
    onChange(checked ? [...value, code] : value.filter((item) => item !== code));
  }

  return (
    <fieldset
      id={id}
      ref={ref}
      tabIndex={-1}
      disabled={disabled}
      aria-describedby={error ? errorIdOf(id) : undefined}
      onBlur={onBlur}
      className="flex flex-col gap-4 outline-none"
    >
      <legend className="mb-3 text-sm leading-none font-medium select-none">Permisos</legend>
      {groups.map((group) => (
        <fieldset key={group.label} className="flex flex-col gap-2">
          <legend className="mb-2 text-sm leading-none text-muted-foreground select-none">{group.label}</legend>
          <div className="flex flex-col divide-y rounded-lg border">
            {group.permissions.map((permission) => {
              const checkboxId = `${id}-${permission.code}`;
              return (
                <label
                  key={permission.code}
                  htmlFor={checkboxId}
                  className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-70"
                >
                  <Checkbox
                    id={checkboxId}
                    checked={value.includes(permission.code)}
                    onCheckedChange={(checked) => toggle(permission.code, checked === true)}
                    aria-invalid={error ? true : undefined}
                  />
                  <span className="min-w-0 wrap-anywhere">{permission.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      {error && (
        <p id={errorIdOf(id)} className="text-sm leading-normal text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}

import type { Ref } from "react";
import { errorIdOf } from "@/components/form-field";
import { Checkbox } from "@/components/ui/checkbox";
import type { Role } from "@/features/users/schemas";

type RoleCheckboxesProps = {
  /** The group's id; its error is `<id>-error`. */
  id: string;
  roles: readonly Role[];
  /** The checked internal role names. */
  value: readonly string[];
  onChange: (value: string[]) => void;
  onBlur?: () => void;
  error?: string;
  disabled?: boolean;
  /** React Hook Form's field ref: focusing it on an error focuses the group. */
  ref?: Ref<HTMLFieldSetElement>;
};

// The Roles checkbox group: one full-width row per role, labelled with its
// label (never its internal name), and the group's error under it.
export function RoleCheckboxes({ id, roles, value, onChange, onBlur, error, disabled = false, ref }: RoleCheckboxesProps) {
  function toggle(name: string, checked: boolean) {
    onChange(checked ? [...value, name] : value.filter((role) => role !== name));
  }

  return (
    <fieldset
      id={id}
      ref={ref}
      tabIndex={-1}
      disabled={disabled}
      aria-describedby={error ? errorIdOf(id) : undefined}
      onBlur={onBlur}
      className="flex flex-col gap-2 outline-none"
    >
      <legend className="mb-2 text-sm leading-none font-medium select-none">Roles</legend>
      <div className="flex flex-col divide-y rounded-lg border">
        {roles.map((role) => {
          const checkboxId = `${id}-${role.name}`;
          return (
            <label
              key={role.name}
              htmlFor={checkboxId}
              className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-50"
            >
              <Checkbox
                id={checkboxId}
                checked={value.includes(role.name)}
                onCheckedChange={(checked) => toggle(role.name, checked === true)}
                aria-invalid={error ? true : undefined}
              />
              <span className="min-w-0 wrap-anywhere">{role.label}</span>
            </label>
          );
        })}
      </div>
      {error && (
        <p id={errorIdOf(id)} className="text-sm leading-normal text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}

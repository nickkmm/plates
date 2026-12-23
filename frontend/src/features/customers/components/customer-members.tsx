import Link from "next/link";
import type { CustomerRef } from "@/features/customers/schemas";

export function CustomerMembers({ members }: { members: readonly CustomerRef[] }) {
  return (
    <section aria-label="Personas y sedes" className="flex flex-col gap-3 border-t pt-4">
      <h3 className="text-base font-semibold text-foreground">Personas y sedes</h3>
      <ul className="flex flex-col">
        {members.map(({ id, name }) => (
          <li key={id}>
            <Link
              href={`/customers?customer=${id}`}
              className="flex min-h-11 items-center rounded-sm text-sm font-medium break-words text-info underline-offset-4 outline-none hover:underline focus-visible:outline-3 focus-visible:outline-ring"
            >
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

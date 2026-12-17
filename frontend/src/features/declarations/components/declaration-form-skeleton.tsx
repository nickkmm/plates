import { Skeleton } from "@/components/ui/skeleton";

// The shape of the first step while its options load.
export function DeclarationFormSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Cargando el formulario</span>
      <Skeleton aria-hidden="true" className="h-24 w-full rounded-xl" />
      <Skeleton aria-hidden="true" className="h-7 w-32" />
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} aria-hidden="true" className="flex flex-col gap-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-11 w-full" />
        </div>
      ))}
    </div>
  );
}

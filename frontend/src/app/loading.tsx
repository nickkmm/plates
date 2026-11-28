export default function Loading() {
  return (
    <div role="status" className="flex flex-1 flex-col gap-3 p-8">
      <span className="sr-only">Cargando</span>
      <div className="h-8 w-1/3 animate-pulse rounded-md bg-muted" />
      <div className="h-4 w-2/3 animate-pulse rounded-md bg-muted" />
      <div className="h-4 w-1/2 animate-pulse rounded-md bg-muted" />
    </div>
  );
}

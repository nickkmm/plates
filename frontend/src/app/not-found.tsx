import { NotFoundState } from "@/features/shell";

// Outside the (app) group, with no shell. The title is rendered here, as in
// (app)/not-found.tsx.
export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col justify-center p-8">
      <title>Página no encontrada</title>
      <NotFoundState />
    </main>
  );
}

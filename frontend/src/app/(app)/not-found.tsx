import { NotFoundState } from "@/features/shell";

// Next doesn't apply metadata from not-found files, so the title is rendered
// here; React moves it into <head>.
export default function NotFound() {
  return (
    <>
      <title>Página no encontrada</title>
      <NotFoundState />
    </>
  );
}

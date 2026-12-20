import { EditorSkeleton } from "@/features/portal";

export default function PortalLoading() {
  return (
    <div className="mx-auto w-full max-w-[640px]">
      <EditorSkeleton />
    </div>
  );
}

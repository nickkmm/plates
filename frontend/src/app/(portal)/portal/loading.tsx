import { EditorSkeleton } from "@/features/portal";

export default function PortalLoading() {
  return (
    <div className="mx-auto w-full max-w-[640px] lg:max-w-[1080px]">
      <EditorSkeleton />
    </div>
  );
}

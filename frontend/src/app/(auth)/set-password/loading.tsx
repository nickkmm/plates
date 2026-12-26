import { SkeletonBlock } from "@/components/skeleton-variants";
import { BrandFrame } from "@/features/auth";

export default function SetPasswordLoading() {
  return (
    <BrandFrame>
      <SkeletonBlock label="Cargando" />
    </BrandFrame>
  );
}

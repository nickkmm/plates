import { SkeletonBlock } from "@/components/skeleton-variants";
import { BrandFrame } from "@/features/auth";

export default function AccountPasswordLoading() {
  return (
    <BrandFrame>
      <SkeletonBlock label="Cargando" />
    </BrandFrame>
  );
}

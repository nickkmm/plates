import { PhotoThumbnail } from "@/components/photo-thumbnail";
import { CARD_SIDE_NAMES, CARD_SIDES, type CardPhotos, countCardPhotos } from "@/lib/card-photos";
import { formatPlate } from "@/lib/format";

type CardPhotoThumbnailsProps = { photos: CardPhotos; plate: string | null };

export function CardPhotoThumbnails({ photos, plate }: CardPhotoThumbnailsProps) {
  if (countCardPhotos(photos) === 0) return null;
  return (
    <div className="flex flex-wrap gap-3">
      {CARD_SIDES.map((side) => {
        const src = photos[side];
        const label = `Tarjeta de la placa ${formatPlate(plate ?? "")}, ${CARD_SIDE_NAMES[side]}`;
        return src && <PhotoThumbnail key={src} src={src} label={label} />;
      })}
    </div>
  );
}

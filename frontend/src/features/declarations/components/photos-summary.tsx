import { PhotoThumbnail } from "@/components/photo-thumbnail";
import {
  type Attachments,
  CARD_PHOTO_SIDES,
  cardPhotoKey,
  DECLARANT_PHOTO_KEYS,
  type PhotoKey,
} from "@/features/declarations/attachments";
import { CARD_PHOTO_LABELS, DECLARANT_PHOTO_LABELS } from "@/features/declarations/schemas";

type PhotosSummaryProps = {
  /** The index of each card, in order. */
  cardIndices: readonly number[];
  photos: Attachments["photos"];
};

export function PhotosSummary({ cardIndices, photos }: PhotosSummaryProps) {
  const groups: { title: string; photos: { key: PhotoKey; label: string }[] }[] = [
    { title: "Tu cédula", photos: DECLARANT_PHOTO_KEYS.map((key) => ({ key, label: DECLARANT_PHOTO_LABELS[key] })) },
    ...cardIndices.map((index, position) => ({
      title: `Tarjeta de propiedad ${position + 1}`,
      photos: CARD_PHOTO_SIDES.map((side) => ({
        key: cardPhotoKey(index, side),
        label: `Tarjeta ${position + 1}, ${CARD_PHOTO_LABELS[side]}`,
      })),
    })),
  ];

  return groups.map((group) => (
    <div key={group.title} className="flex flex-col gap-2">
      <h4 className="text-sm leading-tight">{group.title}</h4>
      <div className="flex flex-wrap gap-2">
        {group.photos.map(({ key, label }) => {
          const photo = photos[key];
          return photo && <PhotoThumbnail key={photo.url} src={photo.url} label={label} />;
        })}
      </div>
    </div>
  ));
}

// What the server accepts for a photo (app/shared/uploads.py).
export const PHOTO_TYPES: readonly string[] = ["image/jpeg", "image/png", "image/webp"];
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export const PHOTO_TYPE_MESSAGE = "Este archivo no es una foto JPG, PNG o WebP. Toma la foto o elige otra.";
export const PHOTO_SIZE_MESSAGE = "La foto pesa más de 5 MB. Toma otra o elige una más liviana.";

const MAX_SIDE = 1600;
const JPEG_QUALITY = 0.82;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The photo could not be decoded."));
    image.src = url;
  });
}

// Phone pictures weigh several MB: a JPEG of at most 1600 px uploads quickly
// on mobile data.
async function toSmallJpeg(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function shrinkPhoto(file: File): Promise<File> {
  if (!PHOTO_TYPES.includes(file.type)) return file;
  try {
    const small = await toSmallJpeg(file);
    return small && small.size < file.size ? new File([small], "foto.jpg", { type: "image/jpeg" }) : file;
  } catch {
    // The original is kept: the server takes up to 5 MB per photo.
    return file;
  }
}

/** The file to send for a chosen photo, or why it can't be sent. It never rejects. */
export async function preparePhoto(chosen: File): Promise<{ file: File } | { error: string }> {
  const file = await shrinkPhoto(chosen);
  if (!PHOTO_TYPES.includes(file.type)) return { error: PHOTO_TYPE_MESSAGE };
  if (file.size > MAX_PHOTO_BYTES) return { error: PHOTO_SIZE_MESSAGE };
  return { file };
}

/** "312 KB", "3,4 MB". */
export function formatFileSize(bytes: number): string {
  const kilobytes = Math.max(1, Math.round(bytes / 1024));
  return kilobytes < 1024 ? `${kilobytes} KB` : `${(kilobytes / 1024).toFixed(1).replace(".", ",")} MB`;
}

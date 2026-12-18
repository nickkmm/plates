import { preparePhoto } from "@/features/declarations/photo-file";

// What the customer adds after Vehículos: the photos, "Perdí mis placas", the
// accepted terms and the signature. It lives in memory only and never reaches
// the saved draft. Every key is the name of the posted field (docs/WEB.md,
// "Public declaration form"), so the API's errors land on it as they come.

export const CARD_PHOTO_SIDES = ["front", "back", "used_plates"] as const;
export type CardPhotoSide = (typeof CARD_PHOTO_SIDES)[number];
export const DECLARANT_PHOTO_KEYS = ["declarant_id_front", "declarant_id_back"] as const;
export type PhotoKey = (typeof DECLARANT_PHOTO_KEYS)[number] | `card_${number}_${CardPhotoSide}`;
export const SIGNATURE_STEP_KEYS = ["accept_terms", "signature"] as const;
export type AttachmentKey = PhotoKey | (typeof SIGNATURE_STEP_KEYS)[number];

export const ATTACHMENT_MESSAGES = {
  photo: "Falta esta foto. Tómala o elige una.",
  accept_terms: "Acepta la declaración para continuar.",
  signature: "Dibuja tu firma en el recuadro.",
  too_heavy:
    "Las fotos pesan demasiado para enviarlas juntas. Vuelve a tomar las más pesadas o declara algunas tarjetas por separado.",
} as const;

// MAX_REQUEST_BYTES (app/declarations/submission.py), less 1 MB for the text
// fields and the multipart headers.
export const MAX_ATTACHMENTS_BYTES = 39 * 1024 * 1024;

export type Photo = { file: File; url: string };

export type Attachments = {
  photos: Readonly<Partial<Record<PhotoKey, Photo>>>;
  /** The slots whose photo is still being shrunk and checked. */
  preparing: ReadonlySet<PhotoKey>;
  /** The indices of the cards with "Perdí mis placas" ticked. */
  platesLost: ReadonlySet<number>;
  termsAccepted: boolean;
  /** A PNG data URL. */
  signature: string | null;
  errors: Readonly<Partial<Record<AttachmentKey, string>>>;
};

const EMPTY: Attachments = {
  photos: {},
  preparing: new Set(),
  platesLost: new Set(),
  termsAccepted: false,
  signature: null,
  errors: {},
};

export function cardPhotoKey(index: number, side: CardPhotoSide): PhotoKey {
  return `card_${index}_${side}`;
}

/** The photos a declaration needs, in the order they are drawn. */
export function requiredPhotos(cardIndices: readonly number[], platesLost: ReadonlySet<number>): PhotoKey[] {
  return [
    ...DECLARANT_PHOTO_KEYS,
    ...cardIndices.flatMap((index) =>
      CARD_PHOTO_SIDES.filter((side) => side !== "used_plates" || !platesLost.has(index)).map((side) =>
        cardPhotoKey(index, side),
      ),
    ),
  ];
}

function without<T extends object>(record: T, keys: readonly string[]): T {
  return Object.fromEntries(Object.entries(record).filter(([key]) => !keys.includes(key))) as T;
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export type AttachmentStore = ReturnType<typeof createAttachmentStore>;

export function createAttachmentStore() {
  let state = EMPTY;
  const listeners = new Set<() => void>();
  // The last file chosen for each slot: the result of any other one, or of a
  // slot that is gone, is discarded.
  const choices = new Map<PhotoKey, File>();
  const pending = new Set<Promise<void>>();
  let drawing = 0;

  const set = (change: Partial<Attachments>) => {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  };
  const track = (work: Promise<void>) => {
    pending.add(work);
    void work.finally(() => pending.delete(work));
    return work;
  };
  const heldPhotos = () => Object.values(state.photos).filter((photo) => photo !== undefined);
  const doneWith = (key: PhotoKey) => new Set([...state.preparing].filter((other) => other !== key));

  const dropPhotos = (keys: readonly PhotoKey[]) => {
    for (const key of keys) {
      choices.delete(key);
      const photo = state.photos[key];
      if (photo) URL.revokeObjectURL(photo.url);
    }
    set({
      photos: without(state.photos, keys),
      preparing: new Set([...state.preparing].filter((key) => !keys.includes(key))),
      errors: without(state.errors, keys),
    });
  };

  const clearSignature = () => {
    drawing++;
    set({ signature: null });
  };

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /** Shrinks and checks a chosen file; a refused one leaves the photo that was there. */
    choosePhoto(key: PhotoKey, chosen: File): Promise<void> {
      choices.set(key, chosen);
      set({ preparing: new Set([...state.preparing, key]) });
      return track(
        preparePhoto(chosen).then((result) => {
          if (choices.get(key) !== chosen) return;
          choices.delete(key);
          if ("error" in result) {
            return set({ preparing: doneWith(key), errors: { ...state.errors, [key]: result.error } });
          }
          const replaced = state.photos[key];
          if (replaced) URL.revokeObjectURL(replaced.url);
          const photo = { file: result.file, url: URL.createObjectURL(result.file) };
          set({
            photos: { ...state.photos, [key]: photo },
            preparing: doneWith(key),
            errors: without(state.errors, [key]),
          });
        }),
      );
    },

    setPlatesLost(index: number, lost: boolean) {
      const others = [...state.platesLost].filter((other) => other !== index);
      set({ platesLost: new Set(lost ? [...others, index] : others) });
      if (lost) dropPhotos([cardPhotoKey(index, "used_plates")]);
    },

    /** A new card can take the index of a removed one, so nothing of it may stay. */
    removeCard(index: number) {
      set({ platesLost: new Set([...state.platesLost].filter((other) => other !== index)) });
      dropPhotos(CARD_PHOTO_SIDES.map((side) => cardPhotoKey(index, side)));
    },

    acceptTerms(accepted: boolean) {
      set({ termsAccepted: accepted, errors: without(state.errors, ["accept_terms"]) });
    },

    /** Keeps the signature of an export of the pad; only the last one counts. */
    saveSignature(png: Promise<Blob>): Promise<void> {
      const current = ++drawing;
      return track(
        png
          .then(toDataUrl)
          .catch(() => null)
          .then((signature) => {
            if (current !== drawing) return;
            set({ signature, errors: signature ? without(state.errors, ["signature"]) : state.errors });
          }),
      );
    },
    clearSignature,

    /** Resolves once no photo is being prepared and no signature exported. */
    async settled() {
      while (pending.size > 0) await Promise.all(pending);
    },

    /** Marks every missing photo and returns the first one, or null. */
    checkPhotos(cardIndices: readonly number[]): PhotoKey | null {
      const required = requiredPhotos(cardIndices, state.platesLost);
      const missing = required.filter((key) => !state.photos[key]);
      set({
        errors: {
          ...without(state.errors, required),
          ...Object.fromEntries(missing.map((key) => [key, state.errors[key] ?? ATTACHMENT_MESSAGES.photo])),
        },
      });
      return missing[0] ?? null;
    },

    /** Marks the terms and the signature when missing and returns the first one, or null. */
    checkSignature(): AttachmentKey | null {
      const missing = SIGNATURE_STEP_KEYS.filter((key) =>
        key === "accept_terms" ? !state.termsAccepted : !state.signature,
      );
      set({
        errors: {
          ...without(state.errors, SIGNATURE_STEP_KEYS),
          ...Object.fromEntries(missing.map((key) => [key, state.errors[key] ?? ATTACHMENT_MESSAGES[key]])),
        },
      });
      return missing[0] ?? null;
    },

    /** Whether the photos and the signature don't fit in one request. */
    tooHeavy(): boolean {
      const photos = heldPhotos().reduce((sum, photo) => sum + photo.file.size, 0);
      return photos + (state.signature?.length ?? 0) > MAX_ATTACHMENTS_BYTES;
    },

    /** Shows the server's errors; a refused signature goes, to be drawn again. */
    refuse(errors: Partial<Record<AttachmentKey, string>>) {
      if (errors.signature) clearSignature();
      set({ errors: { ...state.errors, ...errors } });
    },

    clear() {
      for (const photo of heldPhotos()) URL.revokeObjectURL(photo.url);
      choices.clear();
      drawing++;
      set(EMPTY);
    },
  };
}

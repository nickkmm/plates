import { type Attachments, requiredPhotos } from "@/features/declarations/attachments";
import type { DeclarationFormValues } from "@/features/declarations/schemas";
import { CARD_FIELDS, DECLARANT_FIELDS } from "@/features/declarations/steps";
import { apiErrorFromBody, networkError } from "@/lib/api/errors";

type Submission = {
  values: DeclarationFormValues;
  attachments: Attachments;
  formToken: string;
  /** Null when the form has no Turnstile widget. */
  turnstileResponse: string | null;
  /** The honeypot: a person leaves it empty. */
  website: string;
};

/** The multipart body of PublicDeclarationCreate (app/declarations/schemas.py). */
export function declarationBody(submission: Submission): FormData {
  const { values, attachments, formToken, turnstileResponse, website } = submission;
  const body = new FormData();
  body.set("form_token", formToken);
  body.set("website", website);
  if (turnstileResponse) body.set("cf-turnstile-response", turnstileResponse);
  body.set("acting_as", values.acting_as);
  for (const field of DECLARANT_FIELDS) body.set(`declarant_${field}`, values.declarant[field]);
  if (values.accept_data_policy) body.set("accept_data_policy", "1");
  body.set("marketing_consent", values.marketing_consent);
  if (attachments.termsAccepted) body.set("accept_terms", "1");
  if (attachments.signature) body.set("signature", attachments.signature);
  for (const card of values.cards) {
    for (const field of CARD_FIELDS) body.set(`card_${card.index}_${field}`, String(card[field]));
    if (attachments.platesLost.has(card.index)) body.set(`card_${card.index}_plates_lost`, "1");
  }
  for (const key of requiredPhotos(values.cards.map((card) => card.index), attachments.platesLost)) {
    const photo = attachments.photos[key];
    if (photo) body.set(key, photo.file);
  }
  return body;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * POST /api/public/declarations, once. It uses XMLHttpRequest because fetch
 * reports no upload progress. Rejects with an ApiError on anything but a 201.
 */
export function postDeclaration(body: FormData, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/public/declarations");
    request.setRequestHeader("X-Requested-With", "XMLHttpRequest");
    request.upload.onprogress = ({ lengthComputable, loaded, total }) => {
      if (lengthComputable) onProgress(Math.floor((loaded / total) * 100));
    };
    request.onload = () => {
      if (request.status === 201) resolve();
      else reject(apiErrorFromBody(request.status, parseJson(request.responseText)));
    };
    request.onerror = () => reject(networkError());
    request.onabort = () => reject(networkError());
    request.send(body);
  });
}

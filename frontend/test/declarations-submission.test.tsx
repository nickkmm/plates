import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_TOKEN_AGE_MS, usableFormToken } from "@/features/declarations/api/form-token";
import { declarationBody, postDeclaration } from "@/features/declarations/api/submit-declaration";
import { declarationKeys } from "@/features/declarations/api/declaration-keys";
import { ATTACHMENT_MESSAGES, createAttachmentStore } from "@/features/declarations/attachments";
import { filledCard, filledValues, FORM_OPTIONS } from "@/features/declarations/components/story-fixtures";
import {
  DeclarationFormProvider,
  useDeclarationProgress,
} from "@/features/declarations/context/declaration-form-context";
import { SubmissionProvider, useSubmission } from "@/features/declarations/context/submission-context";
import { PHOTO_SIZE_MESSAGE, PHOTO_TYPE_MESSAGE, preparePhoto } from "@/features/declarations/photo-file";
import { SAVED_DRAFT_KEY } from "@/features/declarations/saved-draft";

const photo = (bytes = 1000, type = "image/jpeg", name = "foto.jpg") => new File([new Uint8Array(bytes)], name, { type });

// jsdom decodes no image and has no canvas: each test says what they do.
let decodes: boolean;
let shrunk: Blob | null;
let objectUrls: number;

beforeEach(() => {
  decodes = true;
  shrunk = new Blob([new Uint8Array(10)], { type: "image/jpeg" });
  objectUrls = 0;
  URL.createObjectURL = () => `blob:${++objectUrls}`;
  URL.revokeObjectURL = () => {};
  vi.stubGlobal(
    "Image",
    class {
      width = 4000;
      height = 3000;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_url: string) {
        queueMicrotask(() => (decodes ? this.onload?.() : this.onerror?.()));
      }
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => ({ drawImage: () => {} }) as unknown as CanvasRenderingContext2D,
  );
  HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback) {
    callback(shrunk);
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("preparePhoto", () => {
  it("sends a smaller JPEG when shrinking helps", async () => {
    const result = await preparePhoto(photo(6 * 1024 * 1024, "image/png", "IMG_1.png"));
    expect(result).toMatchObject({ file: { name: "foto.jpg", type: "image/jpeg", size: 10 } });
  });

  it.each([
    ["the result is not smaller", () => (shrunk = new Blob([new Uint8Array(5000)]))],
    ["there is no result", () => (shrunk = null)],
    ["the photo can't be decoded", () => (decodes = false)],
  ])("keeps the original when %s", async (_case, arrange) => {
    arrange();
    const original = photo(2000);
    expect(await preparePhoto(original)).toEqual({ file: original });
  });

  it("refuses what is not a JPG, PNG or WebP, without shrinking it", async () => {
    expect(await preparePhoto(photo(100, "application/pdf", "cedula.pdf"))).toEqual({ error: PHOTO_TYPE_MESSAGE });
  });

  it("checks the size of the file that would be sent", async () => {
    decodes = false;
    expect(await preparePhoto(photo(5 * 1024 * 1024 + 1))).toEqual({ error: PHOTO_SIZE_MESSAGE });
  });
});

describe("attachment store", () => {
  it("leaves the photo in place when a new one is refused, and says why", async () => {
    const store = createAttachmentStore();
    await store.choosePhoto("declarant_id_front", photo());
    const kept = store.getState().photos.declarant_id_front;
    await store.choosePhoto("declarant_id_front", photo(10, "application/pdf"));
    expect(store.getState().photos.declarant_id_front).toBe(kept);
    expect(store.getState().errors.declarant_id_front).toBe(PHOTO_TYPE_MESSAGE);
  });

  it("marks every missing photo, and Perdí mis placas removes that one", async () => {
    const store = createAttachmentStore();
    await store.choosePhoto("card_0_front", photo());
    expect(store.checkPhotos([0])).toBe("declarant_id_front");
    expect(Object.keys(store.getState().errors).sort()).toEqual(
      ["card_0_back", "card_0_used_plates", "declarant_id_back", "declarant_id_front"],
    );
    store.setPlatesLost(0, true);
    store.checkPhotos([0]);
    expect(store.getState().errors).not.toHaveProperty("card_0_used_plates");
  });

  it("starts a card that reuses a removed card's index empty, and keeps the others", async () => {
    const store = createAttachmentStore();
    for (const key of ["card_0_front", "card_1_front", "card_1_back"] as const) await store.choosePhoto(key, photo());
    store.setPlatesLost(1, true);
    store.removeCard(1);
    const { photos, platesLost } = store.getState();
    expect(Object.keys(photos)).toEqual(["card_0_front"]);
    expect(platesLost.has(1)).toBe(false);
  });

  it("discards a photo still being prepared for a removed card or a replaced slot", async () => {
    const store = createAttachmentStore();
    const removed = store.choosePhoto("card_1_front", photo());
    store.removeCard(1);
    const replaced = store.choosePhoto("card_0_front", photo(1000));
    const latest = photo(2000, "image/png");
    decodes = false;
    const last = store.choosePhoto("card_0_front", latest);
    await Promise.all([removed, replaced, last]);
    expect(store.getState().photos.card_1_front).toBeUndefined();
    expect(store.getState().photos.card_0_front?.file).toBe(latest);
    expect(store.getState().preparing.size).toBe(0);
  });

  it("tells when the photos are too heavy for one request", async () => {
    const store = createAttachmentStore();
    decodes = false;
    for (let index = 0; index < 9; index++) await store.choosePhoto(`card_${index}_front`, photo(4.5 * 1024 * 1024));
    expect(store.tooHeavy()).toBe(true);
    store.removeCard(8);
    expect(store.tooHeavy()).toBe(false);
  });
});

describe("declarationBody", () => {
  it("posts each card under its own index, with Perdí mis placas instead of its photo", async () => {
    const store = createAttachmentStore();
    const values = { ...filledValues([filledCard(), filledCard({ index: 3, plate_number: "KWD91G" })]), accept_data_policy: true, marketing_consent: "NO" };
    for (const key of ["declarant_id_front", "declarant_id_back", "card_0_front", "card_0_back", "card_0_used_plates", "card_3_front", "card_3_back", "card_3_used_plates"] as const) {
      await store.choosePhoto(key, photo());
    }
    store.setPlatesLost(3, true);
    store.acceptTerms(true);
    await store.saveSignature(Promise.resolve(new Blob(["png"], { type: "image/png" })));
    const body = declarationBody({ values, attachments: store.getState(), formToken: "token", turnstileResponse: null, website: "" });

    expect(body.get("card_0_plate_number")).toBe("HMF922");
    expect(body.get("card_3_plate_number")).toBe("KWD91G");
    expect(body.get("card_3_plates_lost")).toBe("1");
    expect(body.has("card_3_used_plates")).toBe(false);
    expect(body.has("card_0_plates_lost")).toBe(false);
    expect(body.get("card_0_used_plates")).toBeInstanceOf(File);
    expect(String(body.get("signature"))).toMatch(/^data:image\/png;base64,/);
    expect(body.get("website")).toBe("");
    expect(body.get("accept_terms")).toBe("1");
    expect(body.get("accept_data_policy")).toBe("1");
    expect(body.get("marketing_consent")).toBe("NO");
    expect(body.has("cf-turnstile-response")).toBe(false);
    expect(body.get("declarant_name")).toBe("Ana María Ruiz");
  });
});

describe("usableFormToken", () => {
  const key = declarationKeys.publicForm();

  it("waits until the token is 3 seconds old", async () => {
    vi.useFakeTimers();
    const client = new QueryClient();
    client.setQueryData(key, FORM_OPTIONS);
    let token: string | null = null;
    void usableFormToken(client).then((value) => (token = value));
    await vi.advanceTimersByTimeAsync(2900);
    expect(token).toBeNull();
    await vi.advanceTimersByTimeAsync(200);
    expect(token).toBe(FORM_OPTIONS.form_token);
  });

  it("restarts the wait when a refetch replaces the token", async () => {
    vi.useFakeTimers();
    const client = new QueryClient();
    client.setQueryData(key, FORM_OPTIONS);
    let token: string | null = null;
    void usableFormToken(client).then((value) => (token = value));
    await vi.advanceTimersByTimeAsync(2000);
    client.setQueryData(key, { ...FORM_OPTIONS, form_token: "fresh" });
    await vi.advanceTimersByTimeAsync(1500);
    expect(token).toBeNull();
    await vi.advanceTimersByTimeAsync(2000);
    expect(token).toBe("fresh");
  });

  it("renews a token close to 2 hours old before using it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "Date"] });
    const client = new QueryClient();
    client.setQueryData(key, FORM_OPTIONS, { updatedAt: Date.now() - MAX_TOKEN_AGE_MS - 1 });
    const fetch = vi.fn(async () => Response.json({ ...FORM_OPTIONS, form_token: "renewed" }));
    vi.stubGlobal("fetch", fetch);
    let token: string | null = null;
    void usableFormToken(client).then((value) => (token = value));
    // The new token is waited out too, from when it arrived.
    for (let step = 0; step < 10 && token === null; step++) await vi.advanceTimersByTimeAsync(500);
    expect(token).toBe("renewed");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

// A fake XMLHttpRequest that answers what the test says.
type Answer = { status: number; body: string } | "network";
let requests: FakeRequest[];
class FakeRequest {
  status = 0;
  responseText = "";
  upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  headers: Record<string, string> = {};
  method = "";
  url = "";
  body: FormData | null = null;
  constructor() {
    requests.push(this);
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: FormData) {
    this.body = body;
  }
  answer(answer: Answer) {
    if (answer === "network") return this.onerror?.();
    this.upload.onprogress?.({ lengthComputable: true, loaded: 10, total: 10 } as ProgressEvent);
    this.status = answer.status;
    this.responseText = answer.body;
    this.onload?.();
  }
}

describe("postDeclaration", () => {
  beforeEach(() => {
    requests = [];
    vi.stubGlobal("XMLHttpRequest", FakeRequest);
  });

  it("posts the body with the API header and reports the progress", async () => {
    const progress: number[] = [];
    const sent = postDeclaration(new FormData(), (percent) => progress.push(percent));
    const [request] = requests;
    expect([request.method, request.url, request.headers["X-Requested-With"]]).toEqual(["POST", "/api/public/declarations", "XMLHttpRequest"]);
    request.answer({ status: 201, body: '{"received": true}' });
    await expect(sent).resolves.toBeUndefined();
    expect(progress).toEqual([100]);
  });

  it("turns nginx's HTML 413, an API error and no connection into ApiErrors", async () => {
    const answers: [Answer, object][] = [
      [{ status: 413, body: "<html>413 Request Entity Too Large</html>" }, { status: 413, code: "unexpected_response" }],
      [{ status: 429, body: '{"error": {"code": "rate_limited", "message": "Espera"}}' }, { status: 429, message: "Espera" }],
      ["network", { status: 0, code: "network_error" }],
    ];
    for (const [answer, error] of answers) {
      const sent = postDeclaration(new FormData(), () => {});
      requests.at(-1)?.answer(answer);
      await expect(sent).rejects.toMatchObject(error);
    }
  });
});

describe("SubmissionProvider", () => {
  beforeEach(() => {
    requests = [];
    vi.stubGlobal("XMLHttpRequest", FakeRequest);
    window.localStorage.clear();
  });

  function renderSubmission() {
    const client = new QueryClient();
    client.setQueryData(declarationKeys.publicForm(), FORM_OPTIONS, { updatedAt: Date.now() - 10_000 });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <DeclarationFormProvider rules={FORM_OPTIONS}>
          <SubmissionProvider siteKey={null}>{children}</SubmissionProvider>
        </DeclarationFormProvider>
      </QueryClientProvider>
    );
    return renderHook(() => ({ submission: useSubmission(), progress: useDeclarationProgress() }), { wrapper });
  }

  it("sends one request for a double tap, and clears the draft once received", async () => {
    window.localStorage.setItem(SAVED_DRAFT_KEY, JSON.stringify({ version: 1 }));
    const { result } = renderSubmission();
    await act(async () => {
      void result.current.submission.submit("");
      void result.current.submission.submit("");
      await vi.waitFor(() => expect(requests).toHaveLength(1));
    });
    expect(result.current.submission.status).toBe("sending");
    await act(async () => requests[0].answer({ status: 201, body: '{"received": true}' }));
    expect(requests).toHaveLength(1);
    expect(result.current.submission.status).toBe("received");
    expect(window.localStorage.getItem(SAVED_DRAFT_KEY)).toBeNull();
  });

  it("says the photos are too heavy on a 413, and lets the customer try again", async () => {
    const { result } = renderSubmission();
    await act(async () => {
      void result.current.submission.submit("");
      await vi.waitFor(() => expect(requests).toHaveLength(1));
    });
    await act(async () => requests[0].answer({ status: 413, body: "<html>413</html>" }));
    expect(result.current.progress.banners.confirmation).toBe(ATTACHMENT_MESSAGES.too_heavy);
    expect(result.current.submission.status).toBe("idle");
    expect(result.current.submission.attempts).toBe(1);
  });
});

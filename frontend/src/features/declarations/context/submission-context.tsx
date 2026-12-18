"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef, useState } from "react";
import { renewFormToken, usableFormToken } from "@/features/declarations/api/form-token";
import { declarationBody, postDeclaration } from "@/features/declarations/api/submit-declaration";
import { ATTACHMENT_MESSAGES } from "@/features/declarations/attachments";
import { useAttachmentActions } from "@/features/declarations/context/attachments-context";
import { useDeclarationForm, useDeclarationProgress } from "@/features/declarations/context/declaration-form-context";
import { mapServerErrors } from "@/features/declarations/server-errors";
import { ApiError, UNEXPECTED_MESSAGE } from "@/lib/api/errors";

type Submission = {
  status: "idle" | "sending" | "received";
  /** Grows after every failed attempt: a Turnstile response works only once. */
  attempts: number;
  /** Whether the customer tried to send without a Turnstile response. */
  unverified: boolean;
  setTurnstileResponse: (response: string | null) => void;
  /** Sends the declaration; does nothing while one is being sent. */
  submit: (website: string) => Promise<void>;
};

const SubmissionContext = createContext<Submission | null>(null);
const UploadContext = createContext<number | null>(null);

type SubmissionProviderProps = {
  /** Null when the form has no Turnstile widget. */
  siteKey: string | null;
  children: ReactNode;
};

export function SubmissionProvider({ siteKey, children }: SubmissionProviderProps) {
  const client = useQueryClient();
  const { getValues, eraseAll } = useDeclarationForm();
  const { setBanners, showErrors } = useDeclarationProgress();
  const attachments = useAttachmentActions();
  const [status, setStatus] = useState<Submission["status"]>("idle");
  const [percent, setPercent] = useState<number | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [unverified, setUnverified] = useState(false);
  const sending = useRef(false);
  const turnstileResponse = useRef<string | null>(null);

  const setTurnstileResponse = useCallback((response: string | null) => {
    turnstileResponse.current = response;
    if (response) setUnverified(false);
  }, []);

  const submission = useMemo<Submission>(() => {
    const fail = (error: ApiError) => {
      if (error.code === "invalid_fields" && error.fields) {
        showErrors(mapServerErrors(error.fields, getValues("cards").map((card) => card.index)));
      } else {
        // nginx refuses a heavy request with its own HTML page: the status decides.
        setBanners({ confirmation: error.status === 413 ? ATTACHMENT_MESSAGES.too_heavy : error.message });
      }
      // A failure here shows up again, with its message, on the next attempt.
      if (error.code === "invalid_form_token") renewFormToken(client).catch(() => {});
    };

    return {
      status,
      attempts,
      unverified,
      setTurnstileResponse,
      submit: async (website) => {
        if (sending.current) return;
        setBanners({});
        if (siteKey && !turnstileResponse.current) return setUnverified(true);
        if (attachments.tooHeavy()) return setBanners({ confirmation: ATTACHMENT_MESSAGES.too_heavy });
        sending.current = true;
        setPercent(null);
        setStatus("sending");
        try {
          const formToken = await usableFormToken(client);
          const body = declarationBody({
            values: getValues(),
            attachments: attachments.getState(),
            formToken,
            turnstileResponse: turnstileResponse.current,
            website,
          });
          await postDeclaration(body, setPercent);
          eraseAll();
          setStatus("received");
        } catch (error) {
          turnstileResponse.current = null;
          setAttempts((count) => count + 1);
          setStatus("idle");
          fail(error instanceof ApiError ? error : new ApiError(0, "unexpected", UNEXPECTED_MESSAGE));
        } finally {
          sending.current = false;
        }
      },
    };
  }, [
    status, attempts, unverified, siteKey, client, getValues, eraseAll, setBanners, showErrors, attachments,
    setTurnstileResponse,
  ]);

  return (
    <SubmissionContext value={submission}>
      <UploadContext value={percent}>{children}</UploadContext>
    </SubmissionContext>
  );
}

export function useSubmission(): Submission {
  const context = useContext(SubmissionContext);
  if (!context) throw new Error("useSubmission must be used inside SubmissionProvider");
  return context;
}

/** How much of the declaration is uploaded, from 0 to 100; null before it starts. */
export function useUploadPercent(): number | null {
  return useContext(UploadContext);
}

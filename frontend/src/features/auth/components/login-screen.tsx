"use client";

import { useQueryState } from "nuqs";
import { useEffect, useRef } from "react";
import { useLogin } from "@/features/auth/api/use-login";
import { LoginForm } from "@/features/auth/components/login-form";
import { LoginLayout } from "@/features/auth/components/login-layout";
import { type LoginValues, WRONG_CREDENTIALS_MESSAGE } from "@/features/auth/schemas";
import { ApiError, UNEXPECTED_MESSAGE } from "@/lib/api/errors";
import { safeNextPath } from "@/lib/api/login-redirect";
import { useSession } from "@/lib/auth";

// The /login screen. Both destinations are full navigations, never the Next
// router: the page after login may still be a Flask page. Without ?next= it
// goes to "/", where Flask picks the first screen the user may open.
export function LoginScreen() {
  const [next] = useQueryState("next");
  const target = next === null ? "/" : safeNextPath(next);
  const session = useSession();
  const login = useLogin();
  // Set before the request starts, so a second Enter sends nothing.
  const submitting = useRef(false);

  useEffect(() => {
    if (session.status === "authenticated") window.location.replace(target);
  }, [session.status, target]);

  function handleSubmit(values: LoginValues) {
    if (submitting.current) return;
    submitting.current = true;
    login.mutate(values, {
      onSuccess: () => window.location.assign(target),
      onError: () => {
        submitting.current = false;
      },
    });
  }

  const error = login.error;
  const rejected = error instanceof ApiError && error.status === 401;
  return (
    <LoginLayout>
      <LoginForm
        onSubmit={handleSubmit}
        // Stays busy after success, while the browser navigates away.
        pending={login.isPending || login.isSuccess}
        error={
          rejected ? WRONG_CREDENTIALS_MESSAGE : error ? (error instanceof ApiError ? error.message : UNEXPECTED_MESSAGE) : null
        }
        passwordRejected={rejected}
      />
    </LoginLayout>
  );
}

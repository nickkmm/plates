"use client";

import { useEffect, useRef, useState } from "react";
import { errorIdOf } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { loadTurnstile } from "@/features/declarations/turnstile";

const ID = "turnstile";
const FAILED_MESSAGE = "No pudimos cargar la verificación de seguridad. Revisa tu conexión e inténtalo de nuevo.";
const MISSING_MESSAGE = "Completa la verificación de seguridad antes de enviar.";

type TurnstileWidgetProps = {
  siteKey: string;
  /** The widget is reset every time it grows: a response works only once. */
  attempts: number;
  /** Whether the customer tried to send without a response. */
  missing: boolean;
  /** Receives each response, and null when there is none or it expired. It must be stable. */
  onResponse: (response: string | null) => void;
};

export function TurnstileWidget({ siteKey, attempts, missing, onResponse }: TurnstileWidgetProps) {
  const group = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const reset = useRef<(() => void) | null>(null);
  const [failed, setFailed] = useState(false);
  const [loads, setLoads] = useState(0);
  const error = failed ? FAILED_MESSAGE : missing ? MISSING_MESSAGE : null;

  useEffect(() => {
    let active = true;
    let remove = () => {};
    loadTurnstile().then(
      (turnstile) => {
        if (!active || !container.current) return;
        // An expired response is renewed by the widget itself.
        const widgetId = turnstile.render(container.current, {
          sitekey: siteKey,
          language: "es",
          size: "flexible",
          callback: (response) => {
            setFailed(false);
            onResponse(response);
          },
          "expired-callback": () => onResponse(null),
          "error-callback": () => {
            onResponse(null);
            setFailed(true);
            return true;
          },
        });
        if (!widgetId) return setFailed(true);
        reset.current = () => turnstile.reset(widgetId);
        remove = () => turnstile.remove(widgetId);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
      reset.current = null;
      onResponse(null);
      remove();
    };
  }, [siteKey, loads, onResponse]);

  useEffect(() => {
    if (attempts > 0) reset.current?.();
  }, [attempts]);

  useEffect(() => {
    if (missing) group.current?.focus();
  }, [missing]);

  return (
    <div
      ref={group}
      role="group"
      aria-label="Verificación de seguridad"
      aria-describedby={error ? errorIdOf(ID) : undefined}
      tabIndex={-1}
      className="flex scroll-mb-36 flex-col items-start gap-3 rounded-lg focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <div ref={container} className="w-full" />
      {error && (
        <p id={errorIdOf(ID)} role="alert" className="text-sm leading-normal text-danger">
          {error}
        </p>
      )}
      {failed && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setFailed(false);
            setLoads((count) => count + 1);
          }}
        >
          Reintentar verificación
        </Button>
      )}
    </div>
  );
}

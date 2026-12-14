"use client";

import { useEffect, useRef } from "react";
import type { FormState } from "@/lib/types";

/**
 * Runs a callback once per action-state update. The callback is stored in a
 * ref so inline parent callbacks do not retrigger the effect (which would
 * otherwise re-run after the parent re-renders from a notice update).
 */
export function useSuccessFeedback(
  state: FormState,
  onSuccess: (message: string) => void,
) {
  const callback = useRef(onSuccess);
  callback.current = onSuccess;

  useEffect(() => {
    if (state.ok && state.message) callback.current(state.message);
  }, [state]);
}

export function useResultFeedback(
  state: FormState,
  onResult: (ok: boolean, message: string) => void,
) {
  const callback = useRef(onResult);
  callback.current = onResult;

  useEffect(() => {
    if (state.message) callback.current(state.ok, state.message);
  }, [state]);
}

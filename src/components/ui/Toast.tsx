"use client";

import type { ReactElement, ReactNode } from "react";

export function ToastProvider(props: { children: ReactNode }): ReactElement {
  void props;
  throw new Error("not implemented");
}

export function useToast(): { show: (message: string) => void } {
  throw new Error("not implemented");
}

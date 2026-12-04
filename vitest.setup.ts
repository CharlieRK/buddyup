import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// Vitest globals are off, so Testing Library's automatic cleanup doesn't run on its own.
afterEach(() => cleanup());

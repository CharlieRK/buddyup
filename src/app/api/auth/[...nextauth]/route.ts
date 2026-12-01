import { handlers } from "@/auth";

// Auth.js owns /api/auth/*; our own endpoints live under /api/v1.
export const { GET, POST } = handlers;

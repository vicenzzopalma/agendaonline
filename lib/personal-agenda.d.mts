import type { LocalDatabase } from "../db/local-sqlite.mjs";
export type PersonalColor = "gold" | "blue" | "green" | "purple" | "rose" | "slate";
export type PersonalEvent = { id: string; title: string; date: string; start: string; end: string; notes: string; color: PersonalColor; updatedAt: number };
export const PERSONAL_COLORS: PersonalColor[];
export class PersonalAgendaError extends Error { status: number; constructor(message: string, status?: number); }
export function listPersonalEvents(ownerId: string, from: unknown, to: unknown, database?: LocalDatabase): PersonalEvent[];
export function createPersonalEvent(ownerId: string, input: Record<string, unknown>, database?: LocalDatabase): PersonalEvent;
export function updatePersonalEvent(ownerId: string, id: unknown, input: Record<string, unknown>, database?: LocalDatabase): PersonalEvent;
export function deletePersonalEvent(ownerId: string, id: unknown, database?: LocalDatabase): void;

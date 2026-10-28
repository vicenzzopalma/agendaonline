import { randomUUID } from "node:crypto";
import { getDatabase } from "../db/local-sqlite.mjs";

// Agenda pessoal: cada consulta e alteração é sempre limitada ao dono, então ninguém vê a agenda de outra pessoa.
export class PersonalAgendaError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export const PERSONAL_COLORS = ["gold", "blue", "green", "purple", "rose", "slate"];
const fields = "id,title,date,start,`end`,notes,color,updated_at AS updatedAt";
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;
const validDay = (value) =>
  typeof value === "string" && DAY.test(value) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;

function readInput(input) {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const notes = typeof input.notes === "string" ? input.notes.trim() : "";
  const { date, start, end } = input;
  if (!title || title.length > 120 || /[\x00-\x1f\x7f]/.test(title)) throw new PersonalAgendaError("Informe um título com até 120 caracteres.");
  if (!validDay(date)) throw new PersonalAgendaError("Escolha uma data válida.");
  if (typeof start !== "string" || !TIME.test(start) || start === "24:00") throw new PersonalAgendaError("Escolha um horário de início válido.");
  if (typeof end !== "string" || !TIME.test(end)) throw new PersonalAgendaError("Escolha um horário de término válido.");
  if (end <= start) throw new PersonalAgendaError("O término deve ser depois do início.");
  if (notes.length > 1000) throw new PersonalAgendaError("As anotações podem ter até 1000 caracteres.");
  const color = PERSONAL_COLORS.includes(input.color) ? input.color : "gold";
  return { title, date, start, end, notes, color };
}

export function listPersonalEvents(ownerId, from, to, database = getDatabase()) {
  if (!validDay(from) || !validDay(to) || to < from) throw new PersonalAgendaError("Período inválido.");
  return database.connection
    .prepare(`SELECT ${fields} FROM personal_events WHERE owner_id=? AND date BETWEEN ? AND ? ORDER BY date, start`)
    .all(ownerId, from, to);
}

export function createPersonalEvent(ownerId, input, database = getDatabase()) {
  const event = readInput(input);
  const db = database.connection, id = randomUUID(), now = Date.now();
  db.prepare("INSERT INTO personal_events(id,owner_id,title,date,start,`end`,notes,color,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)")
    .run(id, ownerId, event.title, event.date, event.start, event.end, event.notes, event.color, now, now);
  return db.prepare(`SELECT ${fields} FROM personal_events WHERE id=?`).get(id);
}

export function updatePersonalEvent(ownerId, id, input, database = getDatabase()) {
  const event = readInput(input);
  const db = database.connection;
  const result = db.prepare("UPDATE personal_events SET title=?,date=?,start=?,`end`=?,notes=?,color=?,updated_at=? WHERE id=? AND owner_id=?")
    .run(event.title, event.date, event.start, event.end, event.notes, event.color, Date.now(), String(id), ownerId);
  if (!result.changes) throw new PersonalAgendaError("Esse compromisso não foi encontrado.", 404);
  return db.prepare(`SELECT ${fields} FROM personal_events WHERE id=?`).get(String(id));
}

export function deletePersonalEvent(ownerId, id, database = getDatabase()) {
  const result = database.connection.prepare("DELETE FROM personal_events WHERE id=? AND owner_id=?").run(String(id), ownerId);
  if (!result.changes) throw new PersonalAgendaError("Esse compromisso não foi encontrado.", 404);
}

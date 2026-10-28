import { getAgendaVisitor } from "../../../lib/agenda-visitor";
import { allowedOrigin } from "../../../lib/runtime";
import {
  PersonalAgendaError,
  createPersonalEvent,
  deletePersonalEvent,
  listPersonalEvents,
  updatePersonalEvent,
} from "../../../lib/personal-agenda.mjs";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
function failure(error: unknown) {
  if (error instanceof PersonalAgendaError) return json({ error: error.message }, error.status);
  if (error instanceof SyntaxError) return json({ error: "Dados inválidos." }, 400);
  console.error("Não foi possível acessar a agenda pessoal.");
  return json({ error: "Não foi possível concluir a operação. Tente novamente." }, 503);
}
export async function GET(request: Request) {
  try {
    const { user } = await getAgendaVisitor(request);
    if (!user) return json({ error: "Entre com seu login para continuar." }, 401);
    const params = new URL(request.url).searchParams;
    return json({ events: listPersonalEvents(user.userId, params.get("from"), params.get("to")) });
  } catch (error) { return failure(error); }
}
export async function POST(request: Request) {
  try {
    const { user } = await getAgendaVisitor(request);
    if (!user) return json({ error: "Entre com seu login para continuar." }, 401);
    if (!request.headers.get("origin") || !allowedOrigin(request)) return json({ error: "Origem inválida." }, 403);
    if (Number(request.headers.get("content-length") || 0) > 8192) return json({ error: "Dados muito extensos." }, 413);
    const text = await request.text();
    if (Buffer.byteLength(text, "utf8") > 8192) return json({ error: "Dados muito extensos." }, 413);
    const body = JSON.parse(text) as Record<string, unknown> | null;
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Dados inválidos." }, 400);
    if (body.action === "create") return json({ event: createPersonalEvent(user.userId, body) }, 201);
    if (body.action === "update") return json({ event: updatePersonalEvent(user.userId, body.id, body) });
    if (body.action === "delete") { deletePersonalEvent(user.userId, body.id); return json({ ok: true }); }
    return json({ error: "Operação inválida." }, 400);
  } catch (error) { return failure(error); }
}

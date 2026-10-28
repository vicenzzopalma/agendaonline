"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
  List,
  LoaderCircle,
  LockKeyhole,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { addDays, minutes, monday, normalizeSearch, parseDay, placeEvents, toTime, TZ } from "../lib/calendar";
import type { Holiday } from "../lib/holidays";
import type { PersonalColor, PersonalEvent } from "../lib/personal-agenda.mjs";
import { nextMonth } from "./calendar-views";
import { Modal } from "./modal";

type Draft = { id?: string; title: string; date: string; start: string; end: string; color: PersonalColor; notes: string };
type View = "week" | "month" | "list";

const COLORS: { value: PersonalColor; label: string }[] = [
  { value: "gold", label: "Dourado" },
  { value: "blue", label: "Azul" },
  { value: "green", label: "Verde" },
  { value: "purple", label: "Roxo" },
  { value: "rose", label: "Rosa" },
  { value: "slate", label: "Cinza" },
];
const HOUR_HEIGHT = 5.75; // rem, igual à agenda compartilhada
const fmt = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("pt-BR", { ...options, timeZone: TZ }).format(parseDay(day));
const isWeekend = (day: string) => parseDay(day).getUTCDay() % 6 === 0;
const holidayLabel = (holidays: Holiday[], day: string) =>
  holidays
    .filter((item) => item.date === day)
    .map((item) => `${item.name} · ${item.kind === "optional" ? "Ponto facultativo" : "Feriado"}`)
    .join(" · ") || undefined;

function personalICS(events: PersonalEvent[], now = new Date()) {
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
  const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  // 24:00 vira 00:00 do dia seguinte, que é o formato aceito pelos calendários.
  const at = (date: string, time: string) =>
    time === "24:00" ? new Date(`${addDays(date, 1)}T00:00:00-03:00`) : new Date(`${date}T${time}:00-03:00`);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Realess//Agenda pessoal//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const event of events)
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.id}@pessoal.agenda.realess`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(at(event.date, event.start))}`,
      `DTEND:${stamp(at(event.date, event.end))}`,
      `SUMMARY:${esc(event.title)}`,
      `DESCRIPTION:${esc(event.notes)}`,
      "CLASS:PRIVATE",
      "END:VEVENT",
    );
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function PersonalAgendaPanel({
  today,
  currentTime,
  holidays,
  jump,
}: {
  today: string;
  currentTime: string;
  holidays: Holiday[];
  // Dia escolhido no calendário da barra lateral enquanto esta aba está aberta.
  jump: { day: string; request: number };
}) {
  // Ao chegar vindo de um compromisso salvo em outra aba, abre direto no dia dele.
  const [anchor, setAnchor] = useState(() => jump.day || today);
  const [view, setView] = useState<View>("week");
  const [search, setSearch] = useState("");
  const [events, setEvents] = useState<PersonalEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const sequence = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Só reage a um clique novo, identificado pelo contador; cliques anteriores à abertura da aba são ignorados.
  const lastJump = useRef(jump.request);
  useEffect(() => {
    if (jump.request === lastJump.current) return;
    lastJump.current = jump.request;
    setAnchor(jump.day);
    setView("week");
  }, [jump.request, jump.day]);

  // A agenda pessoal mostra a semana inteira, de segunda a domingo.
  const weekStart = monday(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const monthFirst = `${anchor.slice(0, 7)}-01`;
  const monthLast = addDays(nextMonth(anchor, 1), -1);
  const gridStart = monday(monthFirst);
  const gridCount = addDays(gridStart, 35) > monthLast ? 35 : 42;
  // Busca sempre a grade do mês inteiro, que também contém a semana do dia escolhido.
  const loadFrom = gridStart;
  const loadTo = addDays(gridStart, 41);

  const refresh = useCallback(async () => {
    const current = ++sequence.current;
    setLoading(true); setLoadError("");
    try {
      const response = await fetch(`/api/personal?from=${loadFrom}&to=${loadTo}`, { cache: "no-store" });
      if (response.status === 401) { window.location.replace("/login"); return; }
      const result = await response.json() as { events?: PersonalEvent[]; error?: string };
      if (!response.ok) throw new Error(result.error || "Não foi possível carregar sua agenda pessoal.");
      if (current === sequence.current) setEvents(result.events || []);
    } catch (error) {
      if (current === sequence.current) { setEvents([]); setLoadError(error instanceof Error ? error.message : "Não foi possível conectar. Tente novamente."); }
    } finally { if (current === sequence.current) setLoading(false); }
  }, [loadFrom, loadTo]);
  useEffect(() => { void refresh(); return () => { sequence.current++; }; }, [refresh]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const container = scrollRef.current;
    const focusCol = container?.querySelector(".day-column.is-focus") as HTMLElement | null;
    if (!container || !focusCol) return;
    const hourColumn = container.querySelector(".hour-column") as HTMLElement | null;
    const left = focusCol.getBoundingClientRect().left - container.getBoundingClientRect().left + container.scrollLeft - (hourColumn?.offsetWidth ?? 0) - 16;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.scrollTo({ left: Math.max(0, left), behavior: reduceMotion ? "auto" : "smooth" });
  }, [anchor, view, loading, jump.request]);

  async function mutate(payload: Record<string, unknown>) {
    setSaving(true); setFormError("");
    try {
      const response = await fetch("/api/personal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (response.status === 401) { window.location.replace("/login"); return false; }
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Não foi possível salvar o compromisso.");
      await refresh(); return true;
    } catch (error) { setFormError(error instanceof Error ? error.message : "Não foi possível conectar. Tente novamente."); return false; }
    finally { setSaving(false); }
  }
  function openNew(date = anchor, start = "09:00") {
    const end = toTime(Math.min(minutes(start) + 60, 24 * 60));
    setFormError(""); setConfirmDelete(false);
    setDraft({ title: "", date, start, end, color: "gold", notes: "" });
  }
  function openEvent(event: PersonalEvent) {
    setFormError(""); setConfirmDelete(false);
    setDraft({ ...event });
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || saving) return;
    if (draft.end <= draft.start) { setFormError("O término deve ser depois do início."); return; }
    const isNew = !draft.id;
    if (await mutate({ action: isNew ? "create" : "update", ...draft })) {
      setDraft(null);
      setAnchor(draft.date);
      setNotice(isNew ? "Compromisso pessoal adicionado." : "Compromisso pessoal atualizado.");
    }
  }
  function move(amount: number) {
    setAnchor(view === "week" ? addDays(anchor, amount * 7) : nextMonth(anchor, amount));
  }

  const query = normalizeSearch(search.trim());
  const filtered = query ? events.filter((e) => normalizeSearch(`${e.title} ${e.notes}`).includes(query)) : events;
  const rangeStart = view === "week" ? weekStart : monthFirst;
  const rangeEnd = view === "week" ? days[6] : monthLast;
  const rangeEvents = filtered.filter((e) => e.date >= rangeStart && e.date <= rangeEnd);
  const periodLabel = view === "week"
    ? `${fmt(weekStart, { day: "numeric", month: "short" })} – ${fmt(days[6], { day: "numeric", month: "short", year: "numeric" })}`
    : fmt(anchor, { month: "long", year: "numeric" }).replace(" de ", " ");
  const status = (e: PersonalEvent) =>
    e.date < today || (e.date === today && e.end <= currentTime) ? "Realizado" : e.date === today && e.start <= currentTime ? "Agora" : "Agendado";

  function download() {
    if (!rangeEvents.length) { setNotice("Não há compromissos pessoais neste período para exportar."); return; }
    const url = URL.createObjectURL(new Blob([personalICS(rangeEvents)], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "realess-agenda-pessoal.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice(`${rangeEvents.length} ${rangeEvents.length === 1 ? "compromisso exportado" : "compromissos exportados"}. Importe o arquivo no Outlook ou Google Agenda.`);
  }

  return <section className="calendar-card personal-agenda" aria-label="Agenda pessoal">
    <div className="calendar-toolbar">
      <div className="calendar-title">
        <h2>{periodLabel}</h2>
        <label className="period-picker">
          <span className="sr-only">Selecionar mês e ano</span>
          <input type="month" min="1900-01" max="2199-12" value={anchor.slice(0, 7)} onChange={(event) => {
            if (/^\d{4}-\d{2}$/.test(event.target.value)) setAnchor(`${event.target.value}-01`);
          }} />
        </label>
        <div className="calendar-arrows">
          <button className="icon-button" aria-label="Período anterior" onClick={() => move(-1)}><ChevronLeft size={17} /></button>
          <button className="icon-button" aria-label="Próximo período" onClick={() => move(1)}><ChevronRight size={17} /></button>
        </div>
        <button className="today-button" onClick={() => setAnchor(today)}>Hoje</button>
        <div className="view-toggle" role="group" aria-label="Visualização da agenda pessoal">
          {([["week", "Semana", CalendarDays], ["month", "Mês", LayoutGrid], ["list", "Lista", List]] as const).map(([key, label, Icon]) => (
            <button key={key} aria-pressed={view === key} className={view === key ? "selected" : ""} onClick={() => setView(key)}>
              <Icon size={14} />{label}
            </button>
          ))}
        </div>
        <button className="button button-primary calendar-create-action" onClick={() => openNew()}><Plus size={17} /> Novo compromisso</button>
      </div>
    </div>
    <div className="calendar-subtoolbar">
      <label className="search-field">
        <Search size={16} />
        <input placeholder="Buscar na agenda pessoal..." aria-label="Buscar na agenda pessoal" value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      <div className="calendar-tools">
        <span className="personal-private"><LockKeyhole size={14} /> Só você vê esta agenda</span>
        <span className="tool-divider" />
        <button className="icon-button" aria-label="Exportar agenda pessoal" title="Exportar agenda pessoal (.ics)" onClick={download}><Download size={16} /></button>
      </div>
    </div>
    {notice && <p className="personal-notice" role="status"><Check size={16} />{notice}</p>}
    {loadError ? <div className="access-state"><p role="alert">{loadError}</p><button className="button button-secondary" onClick={() => void refresh()}><RefreshCw size={15} /> Tentar novamente</button></div>
    : view === "week" ? <div className="week-scroll-container" aria-busy={loading}>
      <div className="week-scroll" tabIndex={0} ref={scrollRef} role="region" aria-label="Agenda pessoal da semana por horários">
        <WeekGrid days={days} today={today} focusDay={anchor} currentTime={currentTime} loading={loading} holidays={holidays}
          events={filtered} onDay={setAnchor} onSlot={openNew} onEvent={openEvent} />
      </div>
    </div>
    : view === "month" ? <div className="month-view" aria-busy={loading}>
      <div className="month-calendar" role="group" aria-label="Calendário mensal da agenda pessoal">
        {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((day) => <div className="month-weekday" key={day}>{day}</div>)}
        {Array.from({ length: gridCount }, (_, index) => {
          const day = addDays(gridStart, index);
          const dayEvents = filtered.filter((e) => e.date === day);
          const holiday = holidays.find((item) => item.date === day);
          return <div key={day} className={`month-day ${day.slice(0, 7) !== anchor.slice(0, 7) ? "other-month" : ""} ${day === anchor ? "selected-day" : ""}`} data-holiday={holiday?.kind}>
            <button type="button" className={`month-day-number ${day === today ? "is-today" : ""}`} title={holidayLabel(holidays, day)}
              onClick={() => setAnchor(day)} aria-pressed={day === anchor} aria-current={day === today ? "date" : undefined}
              aria-label={`${fmt(day, { weekday: "long", day: "numeric", month: "long" })}, ${dayEvents.length} compromissos${holiday ? `, ${holiday.name}` : ""}`}>
              <span>{parseDay(day).getUTCDate()}{holiday && <i className={`holiday-marker ${holiday.kind === "optional" ? "optional-marker" : ""}`} />}</span>
              <span className={`month-day-count ${dayEvents.length ? "has-events" : ""}`} aria-hidden="true">{dayEvents.length || "·"}</span>
            </button>
            <div className="month-events">
              {dayEvents.slice(0, 3).map((event) => <button type="button" key={event.id} className={`month-event tone-${event.color} ${status(event) === "Realizado" ? "event-past" : "event-future"}`} onClick={() => openEvent(event)}>
                <span>{event.start}</span><strong>{event.title}</strong>
              </button>)}
              {dayEvents.length > 3 && <button type="button" className="month-more" onClick={() => setAnchor(day)}>Ver mais {dayEvents.length - 3}</button>}
            </div>
          </div>;
        })}
      </div>
      <SelectedDay day={anchor} events={filtered.filter((e) => e.date === anchor)} status={status} onCreate={() => openNew(anchor)} onEvent={openEvent}
        onWeek={() => setView("week")} />
    </div>
    : <div className="agenda-list" aria-busy={loading}>
      <div className="list-period">{periodLabel}<span>{rangeEvents.length} compromissos</span></div>
      {rangeEvents.length ? rangeEvents.map((e) => <button key={e.id} className="agenda-row" onClick={() => openEvent(e)}>
        <div className="agenda-date"><strong>{fmt(e.date, { day: "2-digit" })}</strong><span>{fmt(e.date, { weekday: "short" })}</span></div>
        <span className={`agenda-dot tone-${e.color}`} />
        <div className="agenda-row-title">
          <strong>{e.title}</strong>
          <small className="booking-status">{status(e)}</small>
          {e.notes && <span>{e.notes}</span>}
        </div>
        <span className="agenda-row-time">{e.start} – {e.end}</span>
        <ChevronRight size={16} />
      </button>) : <div className="empty-state">
        <span><CalendarDays size={28} /></span>
        <h3>{query ? "Nenhum compromisso encontrado." : "Sua agenda pessoal começa aqui."}</h3>
        <p>{query ? "Tente outro termo de busca." : "Adicione academia, consultas, estudos ou o que fizer parte da sua semana."}</p>
        <button className="button button-primary" onClick={() => openNew()}><Plus size={16} /> Novo compromisso</button>
      </div>}
    </div>}
    <footer className="calendar-footer">
      <span><span className="footer-dot" />{rangeEvents.length} compromissos no período</span>
      <span>GMT−3 · São Paulo</span>
    </footer>
    {draft && <Modal title={draft.id ? "Editar compromisso pessoal" : "Novo compromisso pessoal"} subtitle="Visível somente para você." onClose={() => { if (!saving) setDraft(null); }}>
      <form className="booking-form" onSubmit={save} aria-busy={saving}>
        <label>Título <span>*</span><input required maxLength={120} autoFocus value={draft.title} disabled={saving} placeholder="Ex.: Academia, consulta, leitura" onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
        <div className="three-col">
          <label>Data <span>*</span><input type="date" required value={draft.date} disabled={saving} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></label>
          <label>Início <span>*</span><input type="time" required step={300} value={draft.start} disabled={saving} onChange={(e) => setDraft({ ...draft, start: e.target.value })} /></label>
          <label>Término <span>*</span><input type="time" required step={300} value={draft.end} disabled={saving} onChange={(e) => setDraft({ ...draft, end: e.target.value })} /></label>
        </div>
        <fieldset className="personal-colors">
          <legend>Cor</legend>
          {COLORS.map((color) => <label key={color.value} className={`personal-color tone-${color.value}`} title={color.label}>
            <input type="radio" name="color" value={color.value} aria-label={color.label} checked={draft.color === color.value} disabled={saving} onChange={() => setDraft({ ...draft, color: color.value })} />
            <span aria-hidden="true">{draft.color === color.value && <Check size={13} />}</span>
          </label>)}
        </fieldset>
        <label>Anotações<textarea rows={3} maxLength={1000} value={draft.notes} disabled={saving} placeholder="Opcional" onChange={(e) => setDraft({ ...draft, notes: e.target.value })} /></label>
        {formError && <p className="form-error" role="alert">{formError}</p>}
        {confirmDelete ? <div className="modal-actions">
          <span className="personal-confirm">Excluir este compromisso?</span>
          <button type="button" className="button button-secondary" disabled={saving} onClick={() => setConfirmDelete(false)}>Voltar</button>
          <button type="button" className="button button-danger" disabled={saving} onClick={async () => {
            if (await mutate({ action: "delete", id: draft.id })) { setDraft(null); setNotice("Compromisso pessoal excluído."); }
          }}>{saving ? <LoaderCircle size={16} className="spin" /> : <Trash2 size={16} />} Excluir</button>
        </div> : <div className="modal-actions">
          {draft.id && <button type="button" className="button button-secondary danger-text personal-delete" disabled={saving} onClick={() => setConfirmDelete(true)}><Trash2 size={16} /> Excluir</button>}
          <button type="button" className="button button-secondary" disabled={saving} onClick={() => setDraft(null)}>Cancelar</button>
          <button type="submit" className="button button-primary" disabled={saving}>{saving ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />} Salvar</button>
        </div>}
      </form>
    </Modal>}
  </section>;
}

function WeekGrid({ days, today, focusDay, currentTime, loading, holidays, events, onDay, onSlot, onEvent }: {
  days: string[];
  today: string;
  focusDay: string;
  currentTime: string;
  loading: boolean;
  holidays: Holiday[];
  events: PersonalEvent[];
  onDay: (day: string) => void;
  onSlot: (day: string, start: string) => void;
  onEvent: (event: PersonalEvent) => void;
}) {
  const visible = events.filter((e) => days.includes(e.date));
  const startHour = Math.min(7, ...visible.map((e) => Math.floor(minutes(e.start) / 60)));
  const endHour = Math.max(22, ...visible.map((e) => Math.ceil(minutes(e.end) / 60)));
  const hourCount = endHour - startHour;
  // O dia escolhido ganha mais espaço, como na agenda compartilhada.
  const gridTemplateColumns = `4.5rem ${days.map((day) => (day === focusDay ? "minmax(20rem, 2.2fr)" : "minmax(9.5rem, 1fr)")).join(" ")}`;
  const columnClass = (day: string) =>
    `${day === today ? "is-today" : ""} ${day === focusDay ? "is-focus" : ""} ${isWeekend(day) ? "is-weekend" : ""}`;
  return <div className="week-calendar" style={{ minWidth: `${6 * 152 + 320 + 72}px` }}>
    <div className="week-head" style={{ gridTemplateColumns }}>
      <div className="timezone-cell">{loading ? <LoaderCircle size={16} className="spin" /> : "GMT−3"}</div>
      {days.map((day) => {
        const isToday = day === today, isFocus = day === focusDay;
        const count = visible.filter((e) => e.date === day).length;
        const holiday = holidays.find((item) => item.date === day);
        return <button type="button" key={day} title={holidayLabel(holidays, day)} onClick={() => onDay(day)} aria-pressed={isFocus}
          className={`day-heading personal-day-heading ${columnClass(day)} ${holiday ? (holiday.kind === "optional" ? "has-optional" : "has-holiday") : ""}`}>
          <div className="day-heading-top">
            <span>{fmt(day, { weekday: isFocus ? "long" : "short" })}</span>
            {isToday && <span className="today-badge"><span className="today-badge-dot" /> HOJE</span>}
            {isFocus && <span className="today-count-badge">{count} {count === 1 ? "compromisso" : "compromissos"}</span>}
          </div>
          <strong>{fmt(day, { day: "2-digit" })}</strong>
          {holiday && <span className={`holiday-marker ${holiday.kind === "optional" ? "optional-marker" : ""}`} aria-label={holiday.name} />}
        </button>;
      })}
    </div>
    <div className="week-body" style={{ height: `${hourCount * HOUR_HEIGHT}rem`, gridTemplateColumns }}>
      <div className="hour-column">
        {Array.from({ length: hourCount }, (_, i) => <span key={i} style={{ top: `${i * HOUR_HEIGHT}rem` }}>{String(startHour + i).padStart(2, "0")}:00</span>)}
        <span className="hour-end" style={{ top: `${hourCount * HOUR_HEIGHT}rem` }}>{String(endHour).padStart(2, "0")}:00</span>
      </div>
      {days.map((day) => <div key={day} className={`day-column ${columnClass(day)}`}>
        {day === today && minutes(currentTime) >= startHour * 60 && minutes(currentTime) < endHour * 60 &&
          <div className="current-time-indicator" style={{ top: `${((minutes(currentTime) - startHour * 60) / 60) * HOUR_HEIGHT}rem` }} title={`Horário atual: ${currentTime}`}>
            <span className="current-time-pill">{currentTime}</span>
            <span className="current-time-line-rule" />
          </div>}
        {Array.from({ length: hourCount * 2 }, (_, i) => {
          const slot = toTime(startHour * 60 + i * 30);
          return <button key={i} className={`time-slot ${i % 2 === 0 ? "hour-start" : ""}`} style={{ top: `${i * (HOUR_HEIGHT / 2)}rem` }}
            aria-label={`Adicionar à agenda pessoal em ${fmt(day, { day: "numeric", month: "long" })} às ${slot}`} onClick={() => onSlot(day, slot)}>
            <Plus size={14} />
          </button>;
        })}
        {placeEvents(visible.filter((e) => e.date === day)).map(({ event, lane, lanes }) => {
          const top = ((minutes(event.start) - startHour * 60) / 60) * HOUR_HEIGHT;
          const height = Math.max(((minutes(event.end) - minutes(event.start)) / 60) * HOUR_HEIGHT, 1.5);
          const past = event.date < today || (event.date === today && event.end <= currentTime);
          return <button key={event.id} className={`personal-event tone-${event.color} ${past ? "event-past" : ""}`}
            style={{ top: `${top}rem`, height: `${height}rem`, left: `calc(${(lane * 100) / lanes}% + 3px)`, width: `calc(${100 / lanes}% - 6px)` }}
            onClick={() => onEvent(event)} aria-label={`${event.title}, ${event.start} às ${event.end}`}>
            <strong>{event.title}</strong>
            <span>{event.start} – {event.end}</span>
            {event.notes && height >= 3.5 && <small>{event.notes}</small>}
          </button>;
        })}
      </div>)}
    </div>
  </div>;
}

function SelectedDay({ day, events, status, onCreate, onEvent, onWeek }: {
  day: string;
  events: PersonalEvent[];
  status: (event: PersonalEvent) => string;
  onCreate: () => void;
  onEvent: (event: PersonalEvent) => void;
  onWeek: () => void;
}) {
  return <section className="selected-day-agenda" aria-label="Compromissos pessoais do dia selecionado">
    <header>
      <div>
        <span className="eyebrow">DIA SELECIONADO</span>
        <h3>{fmt(day, { weekday: "long", day: "numeric", month: "long" })}</h3>
      </div>
      <div className="personal-day-actions">
        <button type="button" className="button button-secondary" onClick={onWeek}><CalendarDays size={16} /> Ver semana</button>
        <button type="button" className="button button-secondary" onClick={onCreate}><Plus size={16} /> Adicionar compromisso</button>
      </div>
    </header>
    <p className="selected-day-total" role="status">{events.length} {events.length === 1 ? "compromisso" : "compromissos"}</p>
    <div className="selected-day-events" tabIndex={0} role="region" aria-label="Lista de compromissos pessoais do dia">
      {events.length ? [...events].sort((a, b) => a.start.localeCompare(b.start)).map((event) =>
        <button type="button" key={event.id} className={`selected-day-event tone-${event.color} ${status(event) === "Realizado" ? "event-past" : "event-future"}`} onClick={() => onEvent(event)}>
          <span className="selected-event-time">{event.start} – {event.end}</span>
          <span><strong>{event.title}</strong><small>{[event.notes, status(event)].filter(Boolean).join(" · ")}</small></span>
          <ChevronRight size={16} />
        </button>,
      ) : <p className="selected-day-empty"><CalendarDays size={18} /> Nenhum compromisso neste dia.</p>}
    </div>
  </section>;
}

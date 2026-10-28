"use client";

import { useEffect, useRef, useState } from "react";
import { Megaphone, Sparkles } from "lucide-react";

type Update = {
  id: string;
  title: string;
  description: string;
};

// Anúncios mais recentes primeiro. Para anunciar uma atualização, adicione um item no topo com um id novo.
export const UPDATES: Update[] = [
  {
    id: "2026-10-28-agenda-pessoal",
    title: "10/2026 - Nova Agenda pessoal",
    description: "Uma agenda só sua, separada da agenda da equipe, com a semana inteira e visualização por semana, mês ou lista.",
  },
  {
    id: "2026-10-28-barra-lateral-e-dia-em-foco",
    title: "10/2026 - Mais espaço na agenda",
    description: "O menu lateral ficou mais enxuto e o dia escolhido no calendário ganha destaque na visão semanal.",
  },
  {
    id: "2026-10-26-compromissos-pessoais-e-horarios",
    title: "10/2026 - Melhorias nos agendamentos",
    description: "Compromissos sem sala aparecem como Pessoal e a agenda passou a funcionar até as 19h.",
  },
];

const SEEN_KEY = "realess-updates-seen";
const latestId = UPDATES[0]?.id ?? "";

export function UpdatesButton() {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try {
      setUnread(localStorage.getItem(SEEN_KEY) !== latestId);
    } catch {
      // Sem armazenamento do navegador, o aviso de novidade simplesmente não aparece.
    }
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  function toggle() {
    setOpen(!open);
    setUnread(false);
    try {
      localStorage.setItem(SEEN_KEY, latestId);
    } catch {
      // A novidade vale como vista nesta página mesmo sem armazenamento persistente.
    }
  }
  return (
    <div className="updates" ref={ref}>
      <button
        type="button"
        className={`icon-button updates-button ${unread ? "has-unread" : ""}`}
        aria-label={unread ? "Últimas atualizações (nova atualização)" : "Últimas atualizações"}
        aria-expanded={open}
        aria-controls="updates-panel"
        title="Últimas atualizações"
        onClick={toggle}
      >
        <Megaphone size={19} className="updates-icon" fill={unread ? "currentColor" : "none"} />
        {unread && <Sparkles size={13} className="updates-sparkle" aria-hidden="true" />}
      </button>
      {open && (
        <div className="updates-panel" id="updates-panel" role="dialog" aria-label="Últimas atualizações">
          <div className="updates-panel-heading">Últimas atualizações</div>
          <ul className="updates-list">
            {UPDATES.map((update) => (
              <li key={update.id}>
                <button
                  type="button"
                  className={expanded === update.id ? "is-expanded" : ""}
                  aria-expanded={expanded === update.id}
                  onClick={() => setExpanded(expanded === update.id ? null : update.id)}
                >
                  <strong>{update.title}</strong>
                  <span>{update.description}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

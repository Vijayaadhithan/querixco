import { Archive, RotateCcw } from "lucide-react";
import type { Commerce } from "@/features/commerce/model";

export function SavedSearches({
  preferences,
  disabled,
  live,
  onSend,
}: {
  preferences: Commerce["preferences"];
  disabled: boolean;
  live: boolean;
  onSend: (message: string) => void;
}) {
  const archived = preferences.archived_tasks ?? [];
  return (
    <div className="saved-searches">
      <p>Each search keeps its own budget, preferences, and results.</p>
      {!preferences.tasks.length && <p>Your searches will appear as we chat.</p>}
      {preferences.tasks.map((task) => (
        <section
          key={task.id}
          className="saved-search"
          data-active={task.id === preferences.active_task_id}
        >
          <div className="saved-search-heading">
            <strong>{task.query || "Discovering your needs"}</strong>
            {task.id === preferences.active_task_id && <span>Current</span>}
          </div>
          {task.need && <p>{task.need}</p>}
          <div className="saved-search-facts">
            {task.recipient && <span>{task.recipient}</span>}
            {task.filters.min_price != null && (
              <span>Min ${Number(task.filters.min_price).toFixed(2)}</span>
            )}
            {task.filters.max_price != null && (
              <span>Max ${Number(task.filters.max_price).toFixed(2)}</span>
            )}
            {Object.entries(task.filters.attributes ?? {}).map(([name, value]) => (
              <span key={name}>
                {name.replaceAll("_", " ")}: {String(value)}
              </span>
            ))}
          </div>
          {live && (
            <div className="saved-search-actions">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onSend(`Back to task ${task.id}`)}
                aria-label={`Open search for ${task.query}`}
              >
                <RotateCcw size={14} aria-hidden="true" /> Open search
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onSend(`Archive task ${task.id}`)}
                aria-label={`Archive search for ${task.query}`}
              >
                <Archive size={14} aria-hidden="true" /> Archive
              </button>
            </div>
          )}
        </section>
      ))}
      {archived.length > 0 && (
        <details className="saved-search-archive">
          <summary>Archived searches · {archived.length}</summary>
          <p>Reopen a search with its saved preferences and results.</p>
          {archived.map((task) => (
            <button
              key={task.id}
              type="button"
              disabled={disabled || !live}
              onClick={() => onSend(`Back to task ${task.id}`)}
            >
              <RotateCcw size={14} aria-hidden="true" /> {task.query || `Search ${task.id}`}
            </button>
          ))}
        </details>
      )}
    </div>
  );
}

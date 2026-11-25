import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Plus, RotateCcw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { SECTION_CHIP } from "../components/ui";
import { defaultSequence, parseSequence } from "../lib/songText";
import type { Section } from "../lib/types";
import { moveInArray } from "./appStore";

interface Props {
  sections: Section[];
  /** Section ids in sung order. Empty = automatic. */
  value: string[];
  onChange: (sequence: string[]) => void;
  /** What "automatic" means here (defaults to the song's default sequence). */
  automatic?: string[];
  automaticLabel?: string;
}

/**
 * Build the order sections are sung in: click a section to append it, drag chips to reorder,
 * ✕ to remove, or type "V1 C V2 C" directly (like EasySlides).
 */
export function SequenceEditor({ sections, value, onChange, automatic, automaticLabel = "Automatic order" }: Props) {
  const auto = automatic ?? defaultSequence(sections);
  const isAuto = value.length === 0;
  const shown = isAuto ? auto : value;
  const byId = new Map(sections.map((s) => [s.id, s]));

  const [text, setText] = useState(shown.join(" "));
  const [unknown, setUnknown] = useState<string[]>([]);
  useEffect(() => setText(shown.join(" ")), [shown.join(" ")]); // eslint-disable-line react-hooks/exhaustive-deps

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const keys = shown.map((_, i) => `seq-${i}`);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onChange(moveInArray(shown, keys.indexOf(String(active.id)), keys.indexOf(String(over.id))));
  };

  const applyText = () => {
    const parsed = parseSequence(text, sections);
    setUnknown(parsed.unknown);
    if (parsed.unknown.length === 0) onChange(parsed.ids);
  };

  return (
    <div className="space-y-2">
      <div className="flex h-7 items-center gap-2">
        <span className="text-[13px] font-bold text-ink-2">Order</span>
        <span className="text-xs text-ink-3">{isAuto ? automaticLabel : "Custom order"}</span>
        {!isAuto && (
          <button className="btn btn-ghost ml-auto !h-7 !px-2 !text-xs" onClick={() => onChange([])}>
            <RotateCcw size={12} /> Use {automaticLabel.toLowerCase()}
          </button>
        )}
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={keys} strategy={rectSortingStrategy}>
          <div className={`flex min-h-9 flex-wrap gap-1.5 ${isAuto ? "opacity-70" : ""}`} data-no-nav>
            {shown.map((id, i) => {
              const section = byId.get(id);
              return (
                <Chip
                  key={keys[i]}
                  sortKey={keys[i]}
                  label={id}
                  title={section?.label ?? "Missing section"}
                  className={section ? SECTION_CHIP[section.type] : "border-danger bg-danger/10 text-danger"}
                  onRemove={() => onChange(shown.filter((_, j) => j !== i))}
                />
              );
            })}
            {shown.length === 0 && <span className="self-center text-sm text-ink-3">No sections yet.</span>}
          </div>
        </SortableContext>
      </DndContext>

      {sections.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-xs text-ink-3">Add</span>
          {sections.map((s) => (
            <button
              key={s.id}
              className="inline-flex h-6 items-center gap-0.5 rounded border border-dashed border-line-strong px-1.5 text-xs text-ink-2 transition-colors hover:border-accent hover:text-accent-text"
              title={`Add ${s.label ?? s.id}`}
              onClick={() => onChange([...shown, s.id])}
            >
              <Plus size={11} strokeWidth={2.5} /> {s.id}
            </button>
          ))}
        </div>
      )}

      <input
        className="field tracking-wide"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={applyText}
        onKeyDown={(e) => e.key === "Enter" && applyText()}
        placeholder="Type an order, e.g. V1 C V2 C B C"
        aria-label="Sequence as text"
      />
      {unknown.length > 0 && (
        <p className="text-xs text-danger">
          This song has no section called {unknown.join(", ")}. Use the codes shown on the chips above.
        </p>
      )}
    </div>
  );
}

function Chip({
  sortKey,
  label,
  title,
  className,
  onRemove,
}: {
  sortKey: string;
  label: string;
  title: string;
  className: string;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: sortKey });
  return (
    <span
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`inline-flex h-7 cursor-grab items-center gap-1 rounded-md border pr-1 pl-2 text-sm font-bold active:cursor-grabbing ${className} ${isDragging ? "z-10 shadow-pop" : ""}`}
      title={title}
      {...attributes}
      {...listeners}
    >
      {label}
      <button
        className="flex h-5 w-5 items-center justify-center rounded opacity-50 hover:bg-current/10 hover:opacity-100"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onRemove}
        aria-label={`Remove ${label}`}
      >
        <X size={12} strokeWidth={2.5} />
      </button>
    </span>
  );
}

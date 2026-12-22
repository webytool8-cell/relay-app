"use client";

import { Plus } from "lucide-react";
import type { ChecklistItem } from "@/lib/logic";
import type { Category } from "@/lib/model";
import { openSheet } from "./overlay";
import { ChecklistRow } from "./rows";

/** One category of a client's checklist, editable in place. */
export function Checklist({ client, category, items }: { client: string; category: Category; items: ChecklistItem[] }) {
  return (
    <>
      <ul>
        {items
          .filter((item) => item.category === category)
          .map((item) => (
            <ChecklistRow key={item.id} client={client} item={item} />
          ))}
      </ul>
      <button
        type="button"
        onClick={() => openSheet({ kind: "checklistItem", clientId: client, category })}
        className="flex min-h-12 w-full items-center gap-2 border-t border-line px-4 text-sm font-medium text-accent-strong active:bg-accent-soft"
      >
        <Plus size={18} aria-hidden /> Add item
      </button>
    </>
  );
}

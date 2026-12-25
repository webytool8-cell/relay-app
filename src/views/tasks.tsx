"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { openSheet } from "@/components/overlay";
import { TaskRow } from "@/components/rows";
import { Card, Empty, IconButton, Page, Pills } from "@/components/ui";
import { allTasks, filterTasks, TASK_FILTERS, type TaskFilter } from "@/lib/logic";
import { CATEGORY_LABEL } from "@/lib/model";
import { replace } from "@/lib/router";
import { useClientTitle, useDb, useToday } from "@/lib/store";
import { SearchBox } from "./clients";

export function TasksView({ params }: { params: URLSearchParams }) {
  const today = useToday();
  const title = useClientTitle();
  const [query, setQuery] = useState("");
  const requested = params.get("filter") ?? "";
  const filter = (requested in TASK_FILTERS ? requested : "all") as TaskFilter;
  const all = allTasks(useDb());
  const q = query.trim().toLowerCase();
  const tasks = filterTasks(all, filter, today).filter(
    (t) => !q || `${title(t.clientId)} ${t.description} ${CATEGORY_LABEL[t.category]}`.toLowerCase().includes(q),
  );
  const label = (f: TaskFilter) => {
    const count = f === "all" || f === "completed" ? 0 : filterTasks(all, f, today).length;
    return count ? `${TASK_FILTERS[f]} (${count})` : TASK_FILTERS[f];
  };

  return (
    <Page title="Tasks" actions={<IconButton icon={Plus} label="Add task" onClick={() => openSheet({ kind: "task" })} />}>
      <div className="space-y-3">
        <SearchBox label="Search client or task" value={query} onChange={setQuery} />
        <Pills
          label="Filter"
          options={(Object.keys(TASK_FILTERS) as TaskFilter[]).map((value) => ({ value, label: label(value) }))}
          value={filter}
          onChange={(value) => replace(`/tasks?filter=${value}`)}
        />
      </div>
      <Card>
        {tasks.length ? (
          <ul>
            {tasks.map((task) => (
              <TaskRow key={task.id} task={task} />
            ))}
          </ul>
        ) : (
          <Empty>{all.length ? "No tasks here." : "No tasks yet. Use + to add one."}</Empty>
        )}
      </Card>
    </Page>
  );
}

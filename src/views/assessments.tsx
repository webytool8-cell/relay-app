"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { Checklist } from "@/components/checklist";
import { Card, Collapsible, Empty, Link, Page, Pills, ProgressBar } from "@/components/ui";
import { allClients, checklist, pendingApplications, progress } from "@/lib/logic";
import { CATEGORIES, CATEGORY_LABEL, clientTitle } from "@/lib/model";
import { replace } from "@/lib/router";
import { useDb } from "@/lib/store";
import { matchesClient, NotFound, SearchBox } from "./clients";

export function AssessmentsView({ params }: { params: URLSearchParams }) {
  const db = useDb();
  const [query, setQuery] = useState("");
  const pendingOnly = params.get("pending") === "1";
  const pending = pendingApplications(db);
  const clients = allClients(db)
    .filter((c) => c.active && matchesClient(c, query))
    .map((client) => ({ client, applications: pending.filter((p) => p.clientId === client.id) }))
    .filter((row) => !pendingOnly || row.applications.length);

  return (
    <Page title="Assessments">
      <div className="space-y-3">
        <SearchBox label="Search name, number or goal" value={query} onChange={setQuery} />
        <Pills
          label="Show"
          options={[
            { value: "all", label: "All active" },
            { value: "pending", label: "Pending applications" },
          ]}
          value={pendingOnly ? "pending" : "all"}
          onChange={(value) => replace(value === "pending" ? "/assessments?pending=1" : "/assessments")}
        />
      </div>
      <Card>
        {clients.length ? (
          <ul>
            {clients.map(({ client, applications }) => (
              <li key={client.id} className="border-line not-last:border-b">
                <Link to={`/assessments/${client.id}`} className="flex min-h-18 items-center gap-3 py-3 pr-3 pl-4">
                  <span className="min-w-0 flex-1">
                    <ProgressBar label={clientTitle(db, client.id)} value={progress(checklist(db, client.id)).overall} large />
                    {applications.length > 0 && (
                      <span className="mt-1.5 block text-sm text-muted">
                        Pending: {applications.map((a) => a.item).join(", ")}
                      </span>
                    )}
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{pendingOnly && !query ? "No applications are pending." : "No clients match."}</Empty>
        )}
      </Card>
    </Page>
  );
}

export function AssessmentView({ id }: { id: string }) {
  const db = useDb();
  if (!db.clients[id]) return <NotFound />;
  const items = checklist(db, id);
  const { overall, byCategory } = progress(items);
  return (
    <Page
      title={`${clientTitle(db, id)} assessment`}
      back="/assessments"
      actions={
        <Link to={`/clients/${id}`} className="grid min-h-11 place-items-center px-1 text-sm font-medium text-accent-strong">
          Profile
        </Link>
      }
    >
      <Card className="p-4">
        <ProgressBar label="Overall" value={overall} large />
        <p className="mt-2 text-sm text-muted">
          Completed items out of those that apply. Shows administrative progress, not client well-being.
        </p>
      </Card>
      {CATEGORIES.map((category, i) => (
        <Collapsible
          key={category}
          title={CATEGORY_LABEL[category]}
          detail={byCategory[category] === null ? "N/A" : `${byCategory[category]}%`}
          open={i === 0}
        >
          <Checklist client={id} category={category} items={items} />
        </Collapsible>
      ))}
    </Page>
  );
}

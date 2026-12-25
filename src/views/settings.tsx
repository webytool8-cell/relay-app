"use client";

import { Download, RefreshCw, Trash2, Upload } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { toast } from "@/components/overlay";
import { Button, Card, Field, Page, Pills, Section } from "@/components/ui";
import { toDay } from "@/lib/dates";
import { disableReminders, enableReminders, giveFile, setTheme, type Theme, useReminders, useTheme } from "@/lib/device";
import { eraseDevice, exportBackup, importBackup, useStore } from "@/lib/store";
import { signIn, signOut, syncNow, useSync } from "@/lib/sync";

const Note = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted">{children}</p>;
const Panel = ({ children }: { children: ReactNode }) => <Card className="space-y-3 p-4">{children}</Card>;

export function SettingsView() {
  return (
    <Page title="Settings" back="/">
      <SyncSection />
      <RemindersSection />
      <AppearanceSection />
      <Section title="Add to Home Screen">
        <Panel>
          <Note>
            On iPhone, open this page in Safari, tap Share, then “Add to Home Screen”. CaseHub then opens like an app
            and works offline. Do this before entering data: the installed app keeps its own copy.
          </Note>
        </Panel>
      </Section>
      <Section title="Privacy">
        <Panel>
          <Note>
            Client names are optional. If you add them, they’re saved on this device, in backup files and in the
            connected Google Sheet, so protect all three. Notifications and calendar events show the client number only.
            There are no fields for dates of birth, contact details, diagnoses or notes, and typed text is checked for
            common patterns such as phone numbers.
          </Note>
        </Panel>
      </Section>
      <BackupSection />
      <EraseSection />
    </Page>
  );
}

function SyncSection() {
  const sync = useSync();
  const pending = useStore()?.pending.size ?? 0;
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  return (
    <Section title="Google Sheets sync">
      <Panel>
        {sync.mode === "device" && (
          <Note>
            Not set up. Everything is saved on this device only, so download a backup regularly. The project README
            explains how to connect an approved Google Sheet.
          </Note>
        )}
        {sync.mode === "checking" && <Note>Checking…</Note>}
        {sync.mode === "unreachable" && (
          <Note>Offline. Changes are saved on this device and will sync when you’re back online.</Note>
        )}
        {sync.mode === "signed_out" && (
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setChecking(true);
              setError(await signIn(code));
              setChecking(false);
              setCode("");
            }}
          >
            <Field label="Access code" error={error}>
              <input
                type="password"
                autoComplete="current-password"
                required
                className="field"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </Field>
            <Button type="submit" kind="primary" className="w-full" disabled={checking}>
              {checking ? "Signing in…" : "Sign in and sync"}
            </Button>
          </form>
        )}
        {sync.mode === "on" && (
          <>
            <p className="text-sm">
              {sync.busy
                ? "Syncing…"
                : pending
                  ? `${pending} changes waiting to sync.`
                  : sync.lastSynced
                    ? `Up to date as of ${new Date(sync.lastSynced).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`
                    : "Connected."}
            </p>
            {sync.skipped > 0 && (
              <Note>
                {sync.skipped} rows in the sheet were ignored because a value isn’t valid or looks like personal
                information. Check any rows edited by hand.
              </Note>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button icon={RefreshCw} disabled={sync.busy} onClick={() => void syncNow()}>
                Sync now
              </Button>
              <Button onClick={async () => toast((await signOut()) ? "Signed out" : "Couldn’t sign out while offline")}>
                Sign out
              </Button>
            </div>
          </>
        )}
        {sync.error && (
          <p role="alert" className="text-sm font-medium text-crit-ink">
            {sync.error}
          </p>
        )}
      </Panel>
    </Section>
  );
}

function RemindersSection() {
  const on = useReminders();
  const [error, setError] = useState<string | null>(null);
  return (
    <Section title="Reminders">
      <Panel>
        <Pills
          label="Reminders"
          options={[
            { value: "on", label: "On" },
            { value: "off", label: "Off" },
          ]}
          value={on ? "on" : "off"}
          onChange={async (value) => {
            if (value === "off") {
              disableReminders();
              setError(null);
            } else setError(await enableReminders());
          }}
          wrap
        />
        {error && (
          <p role="alert" className="text-sm font-medium text-crit-ink">
            {error}
          </p>
        )}
        <Note>
          Notifies you 30 minutes before a follow-up while CaseHub is open. For an alert when it’s closed, open the
          follow-up and tap “To calendar”.
        </Note>
      </Panel>
    </Section>
  );
}

function AppearanceSection() {
  const theme = useTheme();
  return (
    <Section title="Appearance">
      <Panel>
        <Pills<Theme>
          label="Theme"
          options={[
            { value: "system", label: "Automatic" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
          value={theme}
          onChange={setTheme}
          wrap
        />
      </Panel>
    </Section>
  );
}

function BackupSection() {
  const input = useRef<HTMLInputElement>(null);
  return (
    <Section title="Backup">
      <Panel>
        <Note>Restoring merges a backup with what’s here, keeping the newest version of each record.</Note>
        <div className="grid grid-cols-2 gap-2">
          <Button
            icon={Download}
            onClick={() => void giveFile(`casehub-${toDay(new Date())}.json`, "application/json", exportBackup())}
          >
            Save backup
          </Button>
          <Button icon={Upload} onClick={() => input.current?.click()}>
            Restore
          </Button>
        </div>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          aria-label="Backup file"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) toast(importBackup(await file.text()) ?? "Backup restored");
          }}
        />
      </Panel>
    </Section>
  );
}

function EraseSection() {
  const [confirming, setConfirming] = useState(false);
  return (
    <Section title="Erase this device">
      <Panel>
        <Note>
          Removes all CaseHub data and signs out on this device. The Google Sheet, if connected, isn’t changed. Anything
          not synced or backed up is lost.
        </Note>
        {confirming ? (
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => setConfirming(false)}>Cancel</Button>
            <Button
              kind="danger"
              onClick={async () => {
                setConfirming(false);
                if (!(await signOut())) return toast("Go online first, so this device can be signed out");
                eraseDevice();
                setTheme("system");
                toast("Device erased");
              }}
            >
              Erase everything
            </Button>
          </div>
        ) : (
          <Button kind="danger" icon={Trash2} className="w-full" onClick={() => setConfirming(true)}>
            Erase this device
          </Button>
        )}
      </Panel>
    </Section>
  );
}

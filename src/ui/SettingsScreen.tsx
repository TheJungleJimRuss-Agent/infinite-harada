import { useCallback, useEffect, useRef, useState } from "react";
import { backupFileName, buildBackup, parseBackup, type DatabaseSnapshot } from "../data/backup";
import { isPersisted, requestPersist, storageEstimate } from "../data/persist";
import type { Repository } from "../data/repository";
import { checkForUpdate } from "../pwa/checkForUpdate";
import { isIosSafari, isStandalone } from "../pwa/installNudge";
import { runInstall, useInstallEvent } from "../pwa/installPrompt";
import { Dialog } from "./Dialog";
import { navigate, routeHref } from "./useRoute";

const fmtBytes = (n?: number) => {
  if (n === undefined) return "unknown";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
};

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function SettingsScreen({ repo }: { repo: Repository }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, setPending] = useState<{ snapshot: DatabaseSnapshot; name: string } | null>(null);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [persisted, setPersisted] = useState<boolean | undefined>(undefined);
  const [denied, setDenied] = useState(false);
  const [estimate, setEstimate] = useState<{ usage?: number; quota?: number } | undefined>(undefined);

  const refresh = useCallback(async () => {
    setPersisted(await isPersisted().catch(() => undefined));
    setEstimate(await storageEstimate().catch(() => undefined));
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function onExport() {
    try {
      download(backupFileName(), JSON.stringify(await buildBackup(repo), null, 2));
      setStatus({ kind: "ok", text: "Backup downloaded." });
    } catch (e) {
      setStatus({ kind: "error", text: `Export failed: ${(e as Error).message ?? e}` });
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    const parsed = parseBackup(await file.text().catch(() => ""));
    if (fileRef.current) fileRef.current.value = "";
    if (!parsed.ok) {
      setPending(null);
      setStatus({ kind: "error", text: `Import refused: ${parsed.error} Your data was not changed.` });
      return;
    }
    setStatus(null);
    setPending({ snapshot: parsed.snapshot, name: file.name });
  }

  async function confirmImport() {
    if (!pending) return;
    const { snapshot } = pending;
    setPending(null);
    try {
      await repo.replaceAll(snapshot);
      setStatus({ kind: "ok", text: `Imported ${snapshot.maps.length} map(s), ${snapshot.goals.length} goal(s), ${snapshot.schedule.length} schedule change(s).` });
    } catch (e) {
      setStatus({ kind: "error", text: `Import failed: ${(e as Error).message ?? e}. Your data was not changed.` });
    }
    void refresh();
  }

  async function onPersist() {
    const granted = await requestPersist().catch(() => false);
    setDenied(granted === false);
    void refresh();
  }

  const pct = estimate?.usage !== undefined && estimate.quota ? Math.min(100, (estimate.usage / estimate.quota) * 100) : undefined;

  return (
    <main className="screen">
      <header className="bar">
        <button type="button" className="icon-btn" aria-label="Back" onClick={() => navigate(routeHref.home)}>←</button>
        <h1>Settings</h1>
      </header>

      <section className="settings-section">
        <h2>Backup</h2>
        <p>Export everything (maps, goals and Daily goal history) to a JSON file, or replace all data with a file you exported earlier.</p>
        <div className="row" style={{ justifyContent: "flex-start", marginTop: 0 }}>
          <button type="button" className="btn primary" onClick={onExport}>Export</button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>Import</button>
          <input ref={fileRef} type="file" accept="application/json,.json" aria-label="Backup file" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
        </div>
        {status && (
          <p role={status.kind === "error" ? "alert" : "status"} className={status.kind === "error" ? "banner" : "notice"}>{status.text}</p>
        )}
      </section>

      <section className="settings-section">
        <h2>Storage</h2>
        <p data-testid="persist-state">
          {persisted === undefined ? "Persistence status is not available in this browser."
            : persisted ? "Persistent storage is on. The browser will not clear your data automatically."
            : "Persistent storage is off. The browser may clear data if the device runs low on space."}
        </p>
        {persisted === false && (
          <button type="button" className="btn" onClick={onPersist}>Request persistent storage</button>
        )}
        {denied && persisted === false && (
          <p className="notice">The browser declined for now. Browsers often grant this once the app is installed or used more. Exporting a backup is a good safeguard.</p>
        )}
        <p data-testid="storage-usage">
          {estimate?.usage === undefined ? "Usage is not available in this browser."
            : `Using ${fmtBytes(estimate.usage)}${estimate.quota ? ` of ${fmtBytes(estimate.quota)}` : ""}${pct !== undefined ? ` (${pct < 0.1 ? "<0.1" : pct.toFixed(1)}%)` : ""}.`}
        </p>
      </section>

      <section>
        <h2>Install</h2>
        <InstallInfo />
      </section>

      <section>
        <h2>About</h2>
        <p>Version {__APP_VERSION__}</p>
        <p>
          <button className="btn" onClick={() => {
            setUpdateMsg("Checking...");
            checkForUpdate()
              .then((r) => setUpdateMsg(r === "unsupported" ? "Updates are not available here." : "Checked. A prompt appears if a new version is found."))
              .catch(() => setUpdateMsg("Could not check. Are you offline?"));
          }}>Check for updates</button>{" "}
          {updateMsg && <span role="status">{updateMsg}</span>}
        </p>
      </section>

      {pending && (
        <Dialog title="Replace all data?" onClose={() => setPending(null)}>
          <p>
            Importing <strong>{pending.name}</strong> ({pending.snapshot.maps.length} map(s), {pending.snapshot.goals.length} goal(s)) will
            permanently replace everything currently stored on this device. Export first if you want to keep it.
          </p>
          <div className="row">
            <button type="button" className="btn" onClick={() => setPending(null)}>Cancel</button>
            <button type="button" className="btn danger" onClick={() => void confirmImport()}>Replace</button>
          </div>
        </Dialog>
      )}
    </main>
  );
}

function InstallInfo() {
  const event = useInstallEvent();
  if (isStandalone(window.matchMedia("(display-mode: standalone)").matches, (navigator as { standalone?: boolean }).standalone)) {
    return <p>Installed: you are using the app.</p>;
  }
  if (event) {
    return (
      <>
        <p>Install InfiniteHarada for offline use and safer storage.</p>
        <p><button className="btn primary" onClick={() => void runInstall()}>Install app</button></p>
      </>
    );
  }
  if (isIosSafari(navigator.userAgent, navigator.maxTouchPoints)) {
    return <p>Tap the Share button in Safari, then "Add to Home Screen". The installed app is exempt from Safari deleting a website's data after 7 days without use.</p>;
  }
  return <p>Use your browser's menu and choose "Install app" or "Add to Home Screen". The browser has not offered an install button on this page.</p>;
}

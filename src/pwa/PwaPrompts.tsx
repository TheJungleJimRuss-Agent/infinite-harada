import { useEffect, useState } from "react";
import { registerSW } from "virtual:pwa-register";
import { checkForUpdate } from "./checkForUpdate";
import { flushWrites } from "./flushWrites";
import { dismiss, isDismissed, isIosSafari, isStandalone, nudgeKind } from "./installNudge";
import "./pwa.css";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function useServiceWorker() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [update, setUpdate] = useState<(() => Promise<void>) | null>(null);
  useEffect(() => {
    const updateSW = registerSW({
      onNeedRefresh: () => setNeedRefresh(true),
      onOfflineReady: () => setOfflineReady(true),
    });
    setUpdate(() => async () => {
      await flushWrites();
      await updateSW(true);
    });
    // An installed app resumes without a page load, so the browser never re-checks for a new
    // version on its own; check whenever the app comes back to the foreground.
    const onVisible = () => { if (document.visibilityState === "visible") void checkForUpdate().catch(() => {}); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
  return { needRefresh, offlineReady, dismissOffline: () => setOfflineReady(false), dismissUpdate: () => setNeedRefresh(false), update };
}

function useInstallNudge() {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [hidden, setHidden] = useState(() => isDismissed(localStorage, Date.now()));
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setEvent(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  const kind = nudgeKind({
    standalone: isStandalone(window.matchMedia("(display-mode: standalone)").matches, (navigator as { standalone?: boolean }).standalone),
    dismissed: hidden,
    iosSafari: isIosSafari(navigator.userAgent, navigator.maxTouchPoints),
    hasPrompt: event !== null,
  });
  return {
    kind,
    dismiss: () => {
      dismiss(localStorage, Date.now());
      setHidden(true);
    },
    install: async () => {
      if (!event) return;
      await event.prompt();
      await event.userChoice;
      setEvent(null);
    },
  };
}

export function PwaPrompts() {
  const sw = useServiceWorker();
  const nudge = useInstallNudge();
  const showOffline = sw.offlineReady && !sw.needRefresh;

  return (
    <div className="pwa-stack" aria-live="polite">
      {sw.needRefresh && (
        <div className="pwa-toast" role="status">
          <span>A new version is available.</span>
          <button className="btn primary" onClick={() => void sw.update?.()}>Update</button>
          <button className="btn" onClick={sw.dismissUpdate}>Later</button>
        </div>
      )}
      {showOffline && (
        <div className="pwa-toast" role="status">
          <span>Ready to work offline.</span>
          <button className="btn" onClick={sw.dismissOffline}>OK</button>
        </div>
      )}
      {nudge.kind === "install" && (
        <div className="pwa-toast" role="region" aria-label="Install app">
          <span>Install InfiniteHarada for offline use and safer storage.</span>
          <button className="btn primary" onClick={() => void nudge.install()}>Install</button>
          <button className="btn" onClick={nudge.dismiss}>Not now</button>
        </div>
      )}
      {nudge.kind === "ios" && (
        <div className="pwa-toast" role="region" aria-label="Add to Home Screen">
          <span>
            Add to Home Screen: tap Share, then "Add to Home Screen". Safari can delete a website's data after
            7 days without use; the installed app is exempt.
          </span>
          <button className="btn" onClick={nudge.dismiss}>Dismiss</button>
        </div>
      )}
    </div>
  );
}

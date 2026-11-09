"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Download, RefreshCw, WifiOff, X } from "lucide-react";
import { useI18n } from "./i18n-provider";
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
const Context = createContext<{
  online: boolean;
  installed: boolean;
  install: () => void;
}>({ online: true, installed: false, install: () => {} });
function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}
function subscribeInstalled(callback: () => void) {
  const media = window.matchMedia("(display-mode: standalone)");
  media.addEventListener("change", callback);
  window.addEventListener("appinstalled", callback);
  return () => {
    media.removeEventListener("change", callback);
    window.removeEventListener("appinstalled", callback);
  };
}
const onlineSnapshot = () => navigator.onLine;
const installedSnapshot = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
export function PwaProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const online = useSyncExternalStore(
    subscribeOnline,
    onlineSnapshot,
    () => true,
  );
  const installed = useSyncExternalStore(
    subscribeInstalled,
    installedSnapshot,
    () => false,
  );
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [update, setUpdate] = useState(false);
  const [ios, setIos] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const registration = useRef<ServiceWorkerRegistration | null>(null);
  const requestedReload = useRef(false);
  useEffect(() => {
    const before = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallEvent);
    };
    const installed = () => setPrompt(null);
    const changed = () => {
      if (requestedReload.current) window.location.reload();
    };
    window.addEventListener("beforeinstallprompt", before);
    window.addEventListener("appinstalled", installed);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("controllerchange", changed);
      if (process.env.NODE_ENV === "production")
        navigator.serviceWorker
          .register("/sw.js", { scope: "/", updateViaCache: "none" })
          .then((result) => {
            registration.current = result;
            if (result.waiting && navigator.serviceWorker.controller)
              setUpdate(true);
            result.addEventListener("updatefound", () => {
              const worker = result.installing;
              worker?.addEventListener("statechange", () => {
                if (
                  worker.state === "installed" &&
                  navigator.serviceWorker.controller
                )
                  setUpdate(true);
              });
            });
          })
          .catch(() => {
            /* Installation remains optional if a browser blocks service workers. */
          });
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", before);
      window.removeEventListener("appinstalled", installed);
      navigator.serviceWorker?.removeEventListener("controllerchange", changed);
    };
  }, []);
  async function install() {
    if (prompt) {
      try {
        await prompt.prompt();
        await prompt.userChoice;
        setPrompt(null);
        return;
      } catch {
        setPrompt(null);
      }
    }
    setIos(
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    );
    dialog.current?.showModal();
  }
  return (
    <Context.Provider value={{ online, installed, install }}>
      {children}
      {!online && (
        <div className="connection-banner" role="alert">
          <WifiOff size={18} />
          <span>
            {t(
              "You're offline. Connect to view current availability. Changes cannot be saved offline.",
            )}
          </span>
        </div>
      )}
      {online && update && (
        <div className="update-banner" role="status">
          <span>
            {t("A new version is ready. Reload when your work is saved.")}
          </span>
          <button
            className="button button-sm"
            onClick={() => {
              requestedReload.current = true;
              registration.current?.waiting?.postMessage({
                type: "SKIP_WAITING",
              });
            }}
          >
            <RefreshCw size={16} />
            {t("Reload app")}
          </button>
        </div>
      )}
      <dialog
        ref={dialog}
        className="modal install-dialog"
        aria-labelledby="install-heading"
      >
        <div className="modal-heading">
          <h2 id="install-heading">{t("Install Staydesk")}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label={t("Close dialog")}
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <p>
          {t(
            "Keep your workspace on your home screen and open it like an app.",
          )}
        </p>
        <ol>
          {ios ? (
            <>
              <li>{t("Open this website in Safari and tap Share.")}</li>
              <li>{t("Choose Add to Home Screen, then tap Add.")}</li>
            </>
          ) : (
            <>
              <li>
                {t(
                  "Open your browser menu and choose Install app or Add to Home screen.",
                )}
              </li>
              <li>
                {t(
                  "Confirm installation. If the option is missing, try Chrome or Samsung Internet on Android, or Safari on iPhone.",
                )}
              </li>
            </>
          )}
        </ol>
        <p className="fine-print">
          {t(
            "An internet connection is required for reservations and synchronization.",
          )}
        </p>
        <button className="button" onClick={() => dialog.current?.close()}>
          {t("Got it")}
        </button>
      </dialog>
    </Context.Provider>
  );
}
export function usePwa() {
  return useContext(Context);
}
export function InstallButton() {
  const { installed, install } = usePwa();
  const { t } = useI18n();
  if (installed) return null;
  return (
    <button
      type="button"
      className="install-button button button-outline"
      aria-label={t("Install app")}
      onClick={install}
    >
      <Download size={18} />
      <span>{t("Install app")}</span>
    </button>
  );
}

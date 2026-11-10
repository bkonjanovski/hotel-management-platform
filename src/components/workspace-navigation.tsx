"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
  useSyncExternalStore,
  type ComponentProps,
} from "react";
import {
  workspacePage,
  WORKSPACE_REFRESH_AFTER_MS,
} from "@/lib/workspace-navigation";
import type { Workspace } from "@/types/domain";

const Context = createContext<((href: string) => void) | null>(null);
export const WorkspaceNavigationProvider = Context.Provider;
const NAVIGATION_EVENT = "staydesk:section-change";
function subscribePage(callback: () => void) {
  window.addEventListener("popstate", callback);
  window.addEventListener(NAVIGATION_EVENT, callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener(NAVIGATION_EVENT, callback);
  };
}

// All sections already share the same authorized workspace payload. Keep section
// changes local; fetching that payload again must not block a tab's first paint.
export function useWorkspaceNavigation(data: Workspace, initialPage: string) {
  // A synchronous URL store keeps tab selection independent of any pending
  // App Router refresh transition, including back/forward on mobile WebKit.
  const page = useSyncExternalStore(
    subscribePage,
    () => workspacePage(window.location.pathname) || initialPage,
    () => initialPage,
  );
  const router = useRouter();
  const [view, setView] = useState({
    sourceData: data,
    snapshot: data,
    error: false,
  });
  if (view.sourceData !== data) {
    setView({ sourceData: data, snapshot: data, error: false });
  }
  const { snapshot, error: refreshError } = view;
  const lastRefresh = useRef(0);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const [refreshing, startRefresh] = useTransition();
  useEffect(() => {
    lastRefresh.current = snapshot.loadedAt ?? Date.now();
  }, [snapshot]);
  const refresh = useCallback(() => {
    if (
      refreshing ||
      !navigator.onLine ||
      document.visibilityState !== "visible" ||
      Date.now() - lastRefresh.current < WORKSPACE_REFRESH_AFTER_MS
    )
      return;
    lastRefresh.current = Date.now();
    const controller = new AbortController();
    request.current = controller;
    startRefresh(async () => {
      try {
        const response = await fetch("/api/workspace", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        if (!response.ok) throw new Error("Refresh failed");
        const updated = (await response.json()) as Workspace;
        // A completed server action supersedes any older background read.
        setView((current) =>
          current.sourceData === data
            ? { ...current, snapshot: updated, error: false }
            : current,
        );
      } catch {
        if (!controller.signal.aborted) {
          lastRefresh.current = Date.now();
          setView((current) =>
            current.sourceData === data ? { ...current, error: true } : current,
          );
        }
      } finally {
        if (request.current === controller) request.current = null;
      }
    });
  }, [data, refreshing, router]);
  useEffect(() => {
    const frame = requestAnimationFrame(refresh);
    return () => cancelAnimationFrame(frame);
  }, [page, refresh]);
  useEffect(() => {
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [refresh]);
  const navigate = useCallback(
    (href: string) => {
      if (!workspacePage(href)) return;
      if (window.location.pathname !== href) {
        window.history.pushState(null, "", href);
        window.dispatchEvent(new Event(NAVIGATION_EVENT));
        window.scrollTo(0, 0);
      }
      // Give the local section a frame to render before starting a stale refresh.
      requestAnimationFrame(() => requestAnimationFrame(refresh));
    },
    [refresh],
  );
  const retry = useCallback(() => {
    lastRefresh.current = 0;
    refresh();
  }, [refresh]);
  return { page, navigate, refreshing, refreshError, retry, data: snapshot };
}

export function WorkspaceLink({
  href,
  onNavigate,
  ...props
}: ComponentProps<typeof Link>) {
  const navigate = useContext(Context);
  const local = navigate && typeof href === "string" && workspacePage(href);
  return (
    <Link
      {...props}
      href={href}
      prefetch={local ? false : props.prefetch}
      onNavigate={(event) => {
        onNavigate?.(event);
        if (local) {
          event.preventDefault();
          navigate(href as string);
        }
      }}
    />
  );
}

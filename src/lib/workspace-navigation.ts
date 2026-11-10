export const workspacePaths = {
  "/": "dashboard",
  "/calendar": "calendar",
  "/reservations": "reservations",
  "/properties": "properties",
  "/channels": "channels",
  "/settings": "settings",
} as const;
export function workspacePage(pathname: string): string | undefined {
  return Object.hasOwn(workspacePaths, pathname)
    ? workspacePaths[pathname as keyof typeof workspacePaths]
    : undefined;
}
export const WORKSPACE_REFRESH_AFTER_MS = 30_000;

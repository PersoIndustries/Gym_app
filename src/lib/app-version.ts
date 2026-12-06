/** Semver from package.json; build id from Netlify COMMIT_REF (or "dev" locally). */
export const APP_VERSION = import.meta.env["VITE_APP_VERSION"] as string;
export const APP_BUILD = import.meta.env["VITE_APP_BUILD"] as string;

export function appVersionLabel(): string {
  const v = APP_VERSION || "0.0.0";
  const build = APP_BUILD || "dev";
  return build === "dev" ? `v${v}` : `v${v} · ${build}`;
}

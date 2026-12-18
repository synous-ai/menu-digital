import { ICON_PATHS } from "./icon-paths";

/** Lucide icon from a fixed, trusted set; unknown names render nothing. */
export function Icon({ name }: { name: string }) {
  const paths = Object.hasOwn(ICON_PATHS, name) ? ICON_PATHS[name] : "";
  return (
    <svg
      className="ic"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: paths }}
    />
  );
}

import { clearError, useReportedError } from "../data/errorStore";

/** Visible banner for any failed write. Stays until dismissed. */
export function ErrorBanner() {
  const message = useReportedError();
  if (!message) return null;
  return (
    <div role="alert" className="banner write-banner">
      <span>{message}</span>
      <button type="button" className="btn" onClick={clearError}>Dismiss</button>
    </div>
  );
}

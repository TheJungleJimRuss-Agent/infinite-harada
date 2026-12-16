/**
 * Ask the browser to look for a new service worker. When one is found, the
 * existing "A new version is available" prompt appears on its own.
 * Resolves "unsupported" without a service worker, otherwise "checked".
 */
export async function checkForUpdate(): Promise<"unsupported" | "checked"> {
  if (!("serviceWorker" in navigator)) return "unsupported";
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return "unsupported";
  await reg.update();
  return "checked";
}

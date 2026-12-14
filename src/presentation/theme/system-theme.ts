/**
 * Applies the system's light or dark setting (prefers-color-scheme) before the first paint, and follows
 * its changes (issue #15). Inlined in <head> by the root layout: a plain string, so it runs before React.
 */
export const SYSTEM_THEME_SCRIPT = `(function () {
  try {
    var media = window.matchMedia("(prefers-color-scheme: dark)");
    var apply = function () { document.documentElement.classList.toggle("dark", media.matches); };
    apply();
    media.addEventListener("change", apply);
  } catch (error) {}
})();`;

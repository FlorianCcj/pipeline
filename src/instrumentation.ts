/** Called once when a server instance starts. */
export async function register(): Promise<void> {
  // NEXT_RUNTIME is inlined by Next.js at build time, so the Node.js-only check stays out of the Edge
  // bundle. It cannot go through @/config (D-20) without losing that.
  // eslint-disable-next-line no-restricted-properties
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { checkStartup } = await import("./instrumentation-node");
    checkStartup();
  }
}

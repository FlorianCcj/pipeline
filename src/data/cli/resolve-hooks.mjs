// Lets plain Node run the data layer's TypeScript for `pnpm db:migrate` (D-41), without a build step or a
// TypeScript runner: Node strips the types itself, and these hooks resolve what only the bundler knew,
// the `@/` alias of tsconfig.json and imports written without their `.ts` extension.
import { registerHooks } from "node:module";

const SOURCE_ROOT = new URL("../../", import.meta.url);

registerHooks({
  resolve(specifier, context, nextResolve) {
    const target = specifier.startsWith("@/") ? new URL(specifier.slice(2), SOURCE_ROOT).href : specifier;
    try {
      return nextResolve(target, context);
    } catch (error) {
      const relative = target.startsWith(".") || target.startsWith("file:");
      if (!relative || /\.[cm]?[jt]sx?$/.test(target)) throw error;
      for (const suffix of [".ts", "/index.ts"]) {
        try {
          return nextResolve(target + suffix, context);
        } catch {
          // Next candidate.
        }
      }
      throw error;
    }
  },
});

import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Layer boundaries (presentation -> service -> data, config apart), checked by `pnpm lint`.
// Flat config does not merge the options of a rule: each file group lists all its restrictions.
const PRESENTATION = ["@/app/*", "@/presentation", "@/presentation/*", "**/presentation/*"];
const SERVICE = ["@/service", "@/service/*", "**/service/*"];
const DATA = ["@/data", "@/data/*", "**/data", "**/data/*"];
const CONFIG = ["@/config", "@/config/*"];
const FRAMEWORK = ["react", "react/*", "react-dom", "react-dom/*", "next", "next/*"];
const DATABASE_CLIENTS = ["@libsql/*", "better-sqlite3", "drizzle-orm", "drizzle-orm/*", "@prisma/*", "kysely"];

const NO_DATABASE_CLIENT = {
  group: DATABASE_CLIENTS,
  message: "Only the data layer (src/data/) talks to the database.",
};

function layerRule(files, restrictions) {
  return {
    files,
    rules: { "no-restricted-imports": ["error", { patterns: restrictions }] },
  };
}

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  layerRule(
    ["src/app/**", "src/presentation/**", "src/proxy.ts", "src/instrumentation.ts", "src/instrumentation-node.ts"],
    [
      { group: [...DATA, ...CONFIG], message: "Presentation must not access the data layer nor the environment: go through the service layer." },
      NO_DATABASE_CLIENT,
    ],
  ),
  layerRule(
    ["src/service/**"],
    [
      { group: PRESENTATION, message: "The service layer must not depend on presentation." },
      { group: FRAMEWORK, message: "The service layer is pure code: no React nor Next.js." },
      NO_DATABASE_CLIENT,
    ],
  ),
  layerRule(
    ["src/data/**"],
    [{ group: [...PRESENTATION, ...SERVICE], message: "The data layer must not depend on upper layers." }],
  ),
  layerRule(
    ["src/config/**"],
    [
      { group: [...PRESENTATION, ...SERVICE, ...DATA], message: "The configuration module must not depend on any layer." },
      NO_DATABASE_CLIENT,
    ],
  ),
  // Only src/config/ reads the environment (D-20).
  {
    files: ["src/**"],
    ignores: ["src/config/**"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "process", property: "env", message: "Read the environment through @/config (D-20)." },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;

import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Layer boundaries (presentation -> service -> data, config apart), checked by `pnpm lint`.
// Flat config does not merge the options of a rule: each file group lists all its restrictions.
const PRESENTATION = ["@/app/*", "@/presentation", "@/presentation/*", "**/presentation/*"];
const SERVICE = ["@/service", "@/service/*", "**/service/*"];
const DATA = ["@/data", "@/data/*", "**/data", "**/data/*"];
const CONFIG = ["@/config", "@/config/*"];
const DOMAIN = ["@/domain", "@/domain/*", "**/domain", "**/domain/*"];
const FRAMEWORK = ["react", "react/*", "react-dom", "react-dom/*", "next", "next/*"];
const DATABASE_CLIENTS = ["@libsql/*", "better-sqlite3", "drizzle-orm", "drizzle-orm/*", "@prisma/*", "kysely"];

// Presentation rules (.claude/rules/presentation.md, D-32): colors come from the theme tokens, controls from
// the design system. Checked in string and template literals, where class names and styles live.
const HARD_CODED_COLOR = String.raw`#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|oklch\(|\b(bg|text|border|ring|fill|stroke)-(white|black|(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3})\b`;
const COLOR_MESSAGE = "No hard-coded color: use a theme token (bg-background, text-primary, var(--token)...).";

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
      {
        group: [...DATA, ...CONFIG, ...DOMAIN],
        message: "Presentation must not access the data layer, the model nor the environment: go through the service layer.",
      },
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
  // Services take the model from @/domain and receive their repositories by injection (D-31):
  // only index.ts, which wires them, and the tests, which use in-memory repositories, import @/data.
  {
    files: ["src/service/**"],
    ignores: ["src/service/index.ts", "src/service/**/*.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: PRESENTATION, message: "The service layer must not depend on presentation." },
            { group: FRAMEWORK, message: "The service layer is pure code: no React nor Next.js." },
            NO_DATABASE_CLIENT,
            { group: DATA, message: "Take the model from @/domain; repositories come by injection (D-31)." },
          ],
        },
      ],
    },
  },
  layerRule(
    ["src/domain/**"],
    [
      {
        group: [...PRESENTATION, ...SERVICE, ...DATA, ...CONFIG],
        message: "The model must not depend on any layer (D-31).",
      },
      { group: FRAMEWORK, message: "The model is pure declarations: no React nor Next.js." },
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
  {
    files: ["src/app/**", "src/presentation/**"],
    ignores: ["src/presentation/components/ui/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXOpeningElement[name.name=/^(button|input|select|textarea)$/]",
          message: "No raw form control: use the design system (src/presentation/components/ui).",
        },
        { selector: `Literal[value=/${HARD_CODED_COLOR}/]`, message: COLOR_MESSAGE },
        { selector: `TemplateElement[value.raw=/${HARD_CODED_COLOR}/]`, message: COLOR_MESSAGE },
      ],
    },
  },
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
    // Worktrees of other agents: each one lints itself.
    ".claude/worktrees/**",
  ]),
]);

export default eslintConfig;

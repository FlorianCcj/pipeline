import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

function layerRule(files, group, message) {
  return {
    files,
    rules: {
      "no-restricted-imports": ["error", { patterns: [{ group, message }] }],
    },
  };
}

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Layer boundaries: presentation -> service -> data.
  layerRule(
    ["src/app/**", "src/presentation/**"],
    ["@/data", "@/data/*", "**/data", "**/data/*", "@/config", "@/config/*"],
    "Presentation must not access the data layer nor the environment: go through the service layer.",
  ),
  layerRule(
    ["src/service/**"],
    ["@/app/*", "@/presentation", "@/presentation/*", "**/presentation/*"],
    "The service layer must not depend on presentation.",
  ),
  layerRule(
    ["src/data/**"],
    ["@/app/*", "@/presentation", "@/presentation/*", "**/presentation/*", "@/service", "@/service/*", "**/service/*"],
    "The data layer must not depend on upper layers.",
  ),
  layerRule(
    ["src/config/**"],
    ["@/app/*", "@/presentation", "@/presentation/*", "@/service", "@/service/*", "@/data", "@/data/*"],
    "The configuration module must not depend on any layer.",
  ),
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

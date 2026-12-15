// `pnpm db:migrate` (D-37): applies the schema to the database of DATABASE_URL and DATABASE_AUTH_TOKEN,
// read from the environment only (not from .env.local). Prints the database without its token.
import { applySchema } from "../apply-schema";
import { readDatabaseConfig } from "../database";

try {
  const { version, target } = await applySchema(readDatabaseConfig());
  console.log(`Schéma à jour : version ${version} sur ${target}.`);
} catch (error) {
  console.error(`Schéma non appliqué : ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}

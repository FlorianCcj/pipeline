import "server-only";

/** Read access to environment variables. Each layer picks only the variables it needs (D-20). */
export interface EnvReader {
  /** The value without surrounding spaces; undefined when the variable is missing or empty. */
  get(name: string): string | undefined;
  /** Like get, but throws MissingEnvError when the variable is missing or empty. */
  require(name: string): string;
}

export class MissingEnvError extends Error {
  constructor(readonly variable: string) {
    super(`La variable d'environnement ${variable} est obligatoire.`);
    this.name = "MissingEnvError";
  }
}

/** Reads the source on each call, so values set after creation are seen. */
export function createEnvReader(source: Record<string, string | undefined>): EnvReader {
  const get = (name: string) => source[name]?.trim() || undefined;

  return {
    get,
    require(name) {
      const value = get(name);
      if (value === undefined) throw new MissingEnvError(name);
      return value;
    },
  };
}

/** The process environment: the only place in src/ that reads process.env. */
export const env: EnvReader = createEnvReader(process.env);

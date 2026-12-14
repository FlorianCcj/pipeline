import { describe, expect, it } from "vitest";
import { createEnvReader } from "@/config/env";
import { AppConfigError, readAppConfig, todayIn } from "./clock";

describe("date du jour", () => {
  it("donne la date du jour dans le fuseau de l'app", () => {
    const lateEvening = new Date("2026-12-14T23:30:00Z");

    expect(todayIn("Europe/Paris", lateEvening)).toBe("2026-12-15");
    expect(todayIn("UTC", lateEvening)).toBe("2026-12-14");
  });
});

describe("configuration de l'app", () => {
  it("vaut Europe/Paris par défaut", () => {
    expect(readAppConfig(createEnvReader({}))).toEqual({ timeZone: "Europe/Paris" });
  });

  it("lit APP_TIME_ZONE", () => {
    expect(readAppConfig(createEnvReader({ APP_TIME_ZONE: "America/Montreal" }))).toEqual({
      timeZone: "America/Montreal",
    });
  });

  it("refuse un fuseau inconnu en nommant APP_TIME_ZONE", () => {
    expect(() => readAppConfig(createEnvReader({ APP_TIME_ZONE: "Mars/Olympus" }))).toThrow(AppConfigError);
    expect(() => readAppConfig(createEnvReader({ APP_TIME_ZONE: "Mars/Olympus" }))).toThrow(/APP_TIME_ZONE/);
  });
});

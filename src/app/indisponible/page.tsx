import type { Metadata } from "next";
import { Unavailable } from "@/presentation/errors/unavailable";

export const metadata: Metadata = {
  title: "Indisponible · Pipeline",
};

/** Shown by the proxy, at the address asked for, when the session cannot be checked (issue #10). */
export default function UnavailablePage() {
  return <Unavailable />;
}

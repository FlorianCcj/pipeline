import type { Metadata } from "next";

import { DesignSystem } from "@/presentation/design-system/design-system";

export const metadata: Metadata = {
  title: "Design system · Pipeline",
};

export default function DesignPage() {
  return <DesignSystem />;
}

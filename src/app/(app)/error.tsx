"use client";

import { useEffect } from "react";
import { Unavailable } from "@/presentation/errors/unavailable";

/** Any error of a page or an action of the app, such as a database that stops answering (issue #10). */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return <Unavailable onRetry={retry} />;
}

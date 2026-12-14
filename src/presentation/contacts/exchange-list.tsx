import type { Exchange } from "@/service";
import { formatDate } from "./format-date";

/** The exchanges with a prospect, newest first (lot 4). */
export function ExchangeList({ exchanges }: { exchanges: Exchange[] }) {
  if (exchanges.length === 0) {
    return <p className="text-muted-foreground">Aucun échange pour l&apos;instant.</p>;
  }

  return (
    <ul className="flex flex-col border-t border-rule">
      {exchanges.map((exchange) => (
        <li key={exchange.id} className="flex flex-col gap-1 border-b border-rule py-3">
          <span className="font-bold text-foreground">{formatDate(exchange.date)}</span>
          {exchange.note ? <p className="whitespace-pre-line text-foreground">{exchange.note}</p> : null}
          <span className="text-sm text-muted-foreground">
            Prochain contact prévu : {formatDate(exchange.nextContactDate)}
          </span>
        </li>
      ))}
    </ul>
  );
}

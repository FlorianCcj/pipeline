import Link from "next/link";
import { prospectName } from "@/presentation/prospects/prospect-list";
import type { ContactToMake } from "@/service";
import { formatDate } from "./format-date";

/** « À contacter »: the planned contacts in the order given, the due ones marked in margin red (lot 4). */
export function ToContactList({ contacts }: { contacts: ContactToMake[] }) {
  if (contacts.length === 0) {
    return <p className="text-muted-foreground">Personne à contacter pour l&apos;instant.</p>;
  }

  return (
    <ul className="flex flex-col border-t border-rule">
      {contacts.map(({ prospect, date, due }) => (
        <li
          key={prospect.id}
          data-due={due || undefined}
          className={`flex items-baseline justify-between gap-4 border-b border-l-2 border-rule py-3 pl-3 ${
            due ? "border-l-destructive" : "border-l-transparent"
          }`}
        >
          <Link
            href={`/prospects/${prospect.id}`}
            className="text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {prospectName(prospect)}
          </Link>
          <span className={due ? "text-destructive" : "text-muted-foreground"}>
            {due ? <strong className="mr-2">Dû</strong> : null}
            {formatDate(date)}
          </span>
        </li>
      ))}
    </ul>
  );
}

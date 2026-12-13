import { redirect } from "next/navigation";

// The prospect list is the home of the app.
export default function Home() {
  redirect("/prospects");
}

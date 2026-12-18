import { redirect } from "next/navigation";

/** There is no public landing in the pilot: shops share their /m/[slug] link and owners sign in. */
export default function Home() {
  redirect("/entrar");
}

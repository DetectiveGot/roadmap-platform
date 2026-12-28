import { redirect } from "next/navigation";

/**
 * Opens My roadmaps until the landing page is built here. A failed Google
 * sign-in can return to this address, so its reason is passed on.
 */
export default async function StartPage({ searchParams }: PageProps<"/">) {
  const failed = (await searchParams).auth_error !== undefined;
  redirect(failed ? "/roadmaps?auth_error=failed" : "/roadmaps");
}

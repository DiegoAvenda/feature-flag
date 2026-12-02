import { getSessionCookie } from "better-auth/cookies";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

async function HomeRedirectGate() {
  const cookieStore = await cookies();
  const hasSession = Boolean(
    getSessionCookie(
      new Headers({
        cookie: cookieStore
          .getAll()
          .map((item) => `${item.name}=${item.value}`)
          .join("; "),
      }),
    ),
  );

  if (hasSession) {
    redirect("/acme-corp/production/flags");
  }

  redirect("/login");
  return null;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-black text-sm text-zinc-400">
          Redirecting...
        </div>
      }
    >
      <HomeRedirectGate />
    </Suspense>
  );
}

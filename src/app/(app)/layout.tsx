import { redirect } from "next/navigation";
import { Nav } from "@/components/nav";
import { isAppConfigured, SetupNotice } from "@/components/setup-notice";
import { currentUser, endSession } from "@/lib/auth";

async function signOut() {
  "use server";
  await endSession();
  redirect("/login");
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!isAppConfigured()) return <SetupNotice />;
  const user = await currentUser();
  if (!user) redirect("/login");

  return (
    <div className="lg:flex">
      <Nav name={user.name} isAdmin={user.role === "admin"} expiresAt={user.expiresAt} signOut={signOut} />
      <main className="min-w-0 flex-1 px-4 pb-[calc(96px+env(safe-area-inset-bottom))] pt-4 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">{children}</main>
    </div>
  );
}

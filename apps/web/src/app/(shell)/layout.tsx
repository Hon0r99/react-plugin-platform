import {SidebarNav} from "@/core/shell/SidebarNav";
import {getServerSession} from "next-auth";
import {redirect} from "next/navigation";
import {authOptions} from "@/app/api/auth/[...nextauth]/route";

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  return (
    <div className="flex gap-4 p-4">
      <aside style={{ width: 220 }}>
        <div style={{ fontWeight: 700, marginBottom: 12 }}>Host</div>
        <SidebarNav />
      </aside>
      <main style={{ flex: 1 }}>{children}</main>
    </div>
  );
}
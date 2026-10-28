import {SidebarNav} from "@/core/shell/SidebarNav";
import {getServerSession} from "next-auth";
import {redirect} from "next/navigation";
import { authOptions } from "@repo/auth";
import { getEnabledPlugins } from "@/server/pluginState";

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  // Enabled state is read here, on the server, and handed to the client nav;
  // permissions stay filtered client-side from the live session as before.
  const enabledPluginIds = (await getEnabledPlugins(session.roles)).map(p => p.id);

  return (
    <div className="flex gap-4 p-4">
      <aside style={{ width: 220 }}>
        <div style={{ fontWeight: 700, marginBottom: 12 }}>Host</div>
        <SidebarNav enabledPluginIds={enabledPluginIds} />
      </aside>
      <main style={{ flex: 1 }}>{children}</main>
    </div>
  );
}

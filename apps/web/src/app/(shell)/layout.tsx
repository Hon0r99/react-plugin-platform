import {SidebarNav} from "@/core/shell/SidebarNav";

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", gap: 24, padding: 24 }}>
      <aside style={{ width: 220 }}>
        <div style={{ fontWeight: 700, marginBottom: 12 }}>Host</div>
        <SidebarNav />
      </aside>
      <main style={{ flex: 1 }}>{children}</main>
    </div>
  );
}
import Sidebar from "@/components/ui/Sidebar";
import { ModelProvider } from "@/components/ui/ModelProvider";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ModelProvider>
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <main className="flex-1 min-w-0 h-full overflow-y-auto">{children}</main>
      </div>
    </ModelProvider>
  );
}

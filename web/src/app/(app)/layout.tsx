import AppNav from "@/components/ui/app-nav";
import { ModelProvider } from "@/components/ui/ModelProvider";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ModelProvider>
      <div className="flex h-screen overflow-hidden">
        <AppNav />
        <main className="app-page h-full min-w-0 flex-1 overflow-y-auto pb-20 md:pb-0">
          {children}
        </main>
      </div>
    </ModelProvider>
  );
}

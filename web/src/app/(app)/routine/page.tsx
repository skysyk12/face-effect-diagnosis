import { Suspense } from "react";
import RoutineView from "@/features/routine/RoutineView";

export default function Page() {
  return (
    <div className="px-6 md:px-10 py-8 max-w-6xl">
      <Suspense fallback={null}>
        <RoutineView />
      </Suspense>
    </div>
  );
}

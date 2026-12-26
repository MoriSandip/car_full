import WorkerSidebar from "../Sidebar/WorkerSidebar";
import { TooltipProvider } from "../ui/tooltip";
 
export function WorkerDashboardLayout() {
  return (
    <TooltipProvider>
      <div className="compact-workspace min-h-screen w-full bg-background">
        <WorkerSidebar />
      </div>
    </TooltipProvider>
  );
}

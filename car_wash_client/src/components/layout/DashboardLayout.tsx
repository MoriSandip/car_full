 import Sidebar from "../Sidebar/Sidebar";
import { TooltipProvider } from "../ui/tooltip";
 
export function Dashboard() {
  return (
    <TooltipProvider>
      <div className="compact-workspace flex min-h-screen w-full flex-col bg-background">
        <Sidebar />
      </div>
    </TooltipProvider>
  );
}

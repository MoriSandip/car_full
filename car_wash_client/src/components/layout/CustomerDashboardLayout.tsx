import { TooltipProvider } from "@/components/ui/tooltip";
import CustomerSidebar from "../Sidebar/CustomerSidebar";
  
export default function CustomerDashboardLayout() {
  return (
    <TooltipProvider>
      <div className="compact-workspace min-h-screen w-full bg-background">
        <CustomerSidebar />
 
      </div>
    </TooltipProvider>
  );
}

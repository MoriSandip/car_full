/* eslint-disable @typescript-eslint/no-explicit-any */
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import EditService from "@/pages/Service/Editservice/EditService";
import { useCreateServiceMutation } from "@/redux/features/service/serviceApi";

const AddService = () => {
  const navigate = useNavigate();

  const [createService, { isLoading }] = useCreateServiceMutation();

  const handleService = async (data: any) => {
    try {
      const response = await createService(data).unwrap();

      toast.success(
        response?.message || "Website listing added successfully!"
      );

      navigate("/dashboard/allService");
    } catch (error: any) {
      toast.error(
        error?.data?.message ||
          error?.data?.errorSources?.[0]?.message ||
          "Failed to add service. Please try again."
      );
    }
  };

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Add Website Service Listing
        </h1>
        <p className="text-sm text-muted-foreground">
          This creates public-facing information only. Configure bookable wash
          options separately in the Wash Service Catalog.
        </p>
      </div>
      <EditService
        onSubmit={handleService}
        UpdateLoading={isLoading}
      />
    </div>
  );
};

export default AddService;
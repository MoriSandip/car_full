import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import EditService from "@/pages/Service/Editservice/EditService";
import {
  useGetSingleServiceQuery,
  useUpdateServiceMutation,
} from "@/redux/features/service/serviceApi";

type ServiceResponse = {
  data?: {
    _id?: string;
    title?: string;
    description?: string;
    price?: string | number;
    duration?: string | number;
    image?: string[];
  };
};

const EditServicePage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, isLoading, isError } = useGetSingleServiceQuery(id);
  const [updateService, { isLoading: isSaving }] = useUpdateServiceMutation();
  const service = (data as ServiceResponse | undefined)?.data;

  const saveService = async (formData: Record<string, unknown>) => {
    if (!id) {
      toast.error("Service ID is missing.");
      return;
    }

    try {
      await updateService({ _id: id, data: formData }).unwrap();
      toast.success("Website service listing updated successfully.");
      navigate("/dashboard/allService");
    } catch (error) {
      const response = error as { data?: { message?: string }; message?: string };
      toast.error(response.data?.message || response.message || "Could not update service.");
    }
  };

  if (isLoading) {
    return (
      <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
        <p className="text-center text-slate-500">Loading service…</p>
      </main>
    );
  }
  if (isError || !service) {
    return (
      <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
        <div role="alert" className="rounded-lg bg-red-50 p-4 text-red-700">
          Could not load this website listing. Return to the website listings and try again.
          <button
            type="button"
            onClick={() => navigate("/dashboard/allService")}
            className="ml-2 font-semibold underline"
          >
            Website service listings
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div className="mx-auto max-w-5xl space-y-4">
        <button
          type="button"
          onClick={() => navigate("/dashboard/allService")}
          className="text-sm font-medium text-primary hover:underline"
        >
          Back to website service listings
        </button>
        <h1 className="text-2xl font-bold text-slate-900">
          Edit Website Service Listing
        </h1>
        <EditService
          defaultValues={{
            title: service.title,
            description: service.description,
            price: service.price,
            duration: service.duration,
            image: service.image,
          }}
          onSubmit={saveService}
          UpdateLoading={isSaving}
        />
      </div>
    </main>
  );
};

export default EditServicePage;

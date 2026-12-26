import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import ImagePreview from "@/components/ImagePreview";
import {
  Dialog,
  DialogContent,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAppSelector } from "@/redux/hooks";
import { selectCurrentUser } from "@/redux/features/auth/authSlice";
import { toast } from "sonner";
import EditService from "../Editservice/EditService";
import { TService } from "@/types/ServiceType";
import { useUpdateServiceMutation } from "@/redux/features/service/serviceApi";
import { Link, useNavigate } from "react-router-dom";

const ProductCard: React.FC<TService> = ({
  image,
  title,
  price,
  duration,
  _id,
  description,
}) => {
  interface ServiceFormData {
    title: string;
    price: string;
    duration: string;
    image: string[];
    message: string;
    description: string;
  }
  const user = useAppSelector(selectCurrentUser);

  const navigate = useNavigate();

  const [UpdateService, { isLoading: UpdateLoading }] =
    useUpdateServiceMutation();

  const onSubmit = async (data: ServiceFormData) => {
    const updateData = {
      data,
      _id,
    };
    const result = await UpdateService(updateData).unwrap();
    if (result?.success) {
      toast.success("Edit Successfull");
    }
  };

  const defaultValues = {
    image,
    title,
    price,
    duration,
    description,
  };

  const handelBooking = () => {
    if (!user?.userId) {
      navigate("/login", { state: { from: `/service/${_id}` } });
    }
  };

  return (
    <Card className="max-w-sm bg-[#1C1F26] text-white">
      <CardHeader>
        <div className="h-[200px]">
          <ImagePreview
            src={image[0]}
            alt="Product Image"
            width={400}
            height={200}
            className="rounded-md"
          />
        </div>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col space-y-2">
        <div className="text-lg font-bold">Price: ${price}</div>
        <div className="text-sm">Duration: {duration} Min</div>

        {user?.role === "admin" ? (
          <div className="flex justify-evenly mt-2 items-center">
            <Dialog>
              <DialogTrigger>
                <Button className="w-[80%] bg-white text-black hover:bg-slate-400">
                  Edit
                </Button>
              </DialogTrigger>
              <DialogContent className="h-[80%] overflow-auto">
                <EditService
                  onSubmit={onSubmit}
                  defaultValues={defaultValues}
                  UpdateLoading={UpdateLoading}
                />
              </DialogContent>
            </Dialog>
          </div>
        ) : (
          <div className="flex gap-3">
            <Link to={`/service/${_id}`}>
              <Button className="bg-white text-black hover:bg-slate-300">
                See Details
              </Button>
            </Link>
            <Button
              onClick={() =>
                user?.userId ? navigate("/customer/bookings") : handelBooking()
              }
              className="w-[80%] bg-white text-black hover:bg-slate-400"
            >
              Book Now
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default ProductCard;

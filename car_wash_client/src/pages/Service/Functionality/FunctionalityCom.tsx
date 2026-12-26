/* eslint-disable @typescript-eslint/no-explicit-any */
import CarForm from "@/components/form/CarForm";
import CarInput from "@/components/form/CarInput";
import { Button } from "@/components/ui/button";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Define the props type
interface FunctionalityComponentProps {
  setSearch: React.Dispatch<
    React.SetStateAction<{ name: string; value: string | undefined }>
  >;
  setFilter: React.Dispatch<
    React.SetStateAction<{ name: string; value: string | undefined }>
  >;
  setSort: React.Dispatch<
    React.SetStateAction<{ name: string; value: string | undefined }>
  >;
  hasActiveFilters: boolean;
}
const FunctionalityComponent: React.FC<FunctionalityComponentProps> = ({
  setSearch,
  setFilter,
  setSort,
  hasActiveFilters,
}) => {
  const handleSearchChange = (data: any) => {
    setSearch((prev) => ({ ...prev, value: data?.search }));
  };

  const handleFilterChange = (value: string) => {
    setFilter({ name: "title", value });
  };

  const handleSortChange = (value: string) => {
    setSort((prev) => ({ ...prev, value }));
  };
  const handleAllData = () => {
    setSearch((prev) => ({ ...prev, value: "" }));
    setFilter({ name: "", value: "" });
    setSort((prev) => ({ ...prev, value: "" }));
  };
  return (
    <div className="p-4">
      <CollapsibleFilterPanel
        className="w-full"
        title={<h2 className="text-sm font-semibold">Filter services</h2>}
        hasActiveFilters={hasActiveFilters}
      >
        <div className="flex flex-col space-y-4">
          <CarForm
            onSubmit={handleSearchChange}
            className="flex items-center space-x-2"
          >
            <CarInput
              type="text"
              label="Search"
              name="search"
              placeholder="Search..."
            />
            <Button
              className="mt-8 bg-white text-black hover:bg-slate-100"
              type="submit"
            >
              Search
            </Button>
          </CarForm>
          <div>
            <Label htmlFor="filter">Filter</Label>
            <Select onValueChange={handleFilterChange}>
              <SelectTrigger id="filter">
                <SelectValue placeholder="Select Filter" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Exterior Wash">Exterior Wash</SelectItem>
                <SelectItem value="Interior Detailing">
                  Interior Cleaning
                </SelectItem>
                <SelectItem value="Tire Cleaning">Tire Cleaning</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="pb-6">
            <Label htmlFor="sort">Sort</Label>
            <Select onValueChange={handleSortChange}>
              <SelectTrigger id="sort">
                <SelectValue placeholder="Select Sort Order" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="price">Price</SelectItem>
                <SelectItem value="updatedAt">New Product</SelectItem>
                <SelectItem value="title">A-Z</SelectItem>
                <SelectItem value="-rating">Rating</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            onClick={handleAllData}
            className="bg-white text-black hover:bg-slate-300"
          >
            All Data
          </Button>
        </div>
      </CollapsibleFilterPanel>
    </div>
  );
};

export default FunctionalityComponent;

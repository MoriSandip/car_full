/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import CarForm from "@/components/form/CarForm";
import CarInput from "@/components/form/CarInput";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import { parsePriceInput } from "@/utils/decimalInput";

interface ServiceFormProps {
  onSubmit: (data: any) => void;
  defaultValues?: {
    image?: string[];
    title?: string;
    description?: string;
    price?: string | number;
    duration?: string | number;
  };
  UpdateLoading?: boolean;
}

const EditService: React.FC<ServiceFormProps> = ({
  onSubmit,
  defaultValues,
  UpdateLoading,
}) => {
  const [message, setMessage] = useState(defaultValues?.description || "");

  const [imageInput, setImageInput] = useState<string>(
    defaultValues?.image?.join(", ") || ""
  );

  const handleTextareaChange = (
    e: React.ChangeEvent<HTMLTextAreaElement>
  ) => {
    setMessage(e.target.value);
  };

  const handleImageInputChange = (
    e: React.ChangeEvent<HTMLTextAreaElement>
  ) => {
    setImageInput(e.target.value);
  };

  const handleFormSubmit = (data: any) => {
    const price = parsePriceInput(String(data.price ?? ""));
    if (price === null) return;
    const payload = {
      title: String(data.title || "").trim(),
      description: message.trim(),
      price,
      duration: Number(data.duration),
      image: imageInput
        .split(",")
        .map((url) => url.trim())
        .filter(Boolean),
    };

    onSubmit(payload);
  };

  return (
    <Card className="mx-auto w-[80%] p-6">
      <CarForm
        onSubmit={handleFormSubmit}
        defaultValues={defaultValues}
        className="space-y-4"
      >
        <div>
          <CarInput
            type="text"
            name="title"
            label="Listing title"
            placeholder="Website listing title"
          />
        </div>

        <div>
          <CarInput
            type="text"
            name="price"
            inputMode="decimal"
            label="Display price"
            placeholder="Display price"
          />
        </div>

        <div>
          <CarInput
            type="number"
            name="duration"
            label="Estimated duration (minutes)"
            placeholder="Estimated duration"
          />
        </div>

        <div>
          <label htmlFor="description">Description</label>
          <Textarea
            id="description"
            name="description"
            placeholder="Type your description here."
            value={message}
            onChange={handleTextareaChange}
          />
        </div>

        <div>
          <label htmlFor="image">Image URLs (comma-separated)</label>
          <Textarea
            id="image"
            name="image"
            placeholder="Enter image URLs separated by commas"
            value={imageInput}
            onChange={handleImageInputChange}
          />
        </div>

        <SupportWriteAction>
          <Button
            type="submit"
            className="w-full"
            disabled={UpdateLoading}
          >
            {UpdateLoading ? "Saving..." : "Save Listing"}
          </Button>
        </SupportWriteAction>
      </CarForm>
    </Card>
  );
};

export default EditService;
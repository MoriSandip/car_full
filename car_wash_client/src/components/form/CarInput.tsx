import type { InputHTMLAttributes } from "react";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "../ui/form";
import { Input } from "../ui/input";
import { isDecimalInput } from "@/utils/decimalInput";
type TInputProps = {
  type: string;
  name: string;
  placeholder: string;
  label?: string;
  disabled?: boolean;
  className?: string;
  inputMode?: InputHTMLAttributes<HTMLInputElement>["inputMode"];
};
const CarInput = ({
  type,
  name,
  label,
  disabled,
  placeholder,
  className = "",
  inputMode,
}: TInputProps) => {
  return (
    <FormField
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              {...field}
              type={type}
              inputMode={inputMode}
              pattern={
                name === "price"
                  ? "(?:[0-9]+(?:\\.[0-9]{1,2})?|\\.[0-9]{1,2})"
                  : undefined
              }
              onChange={(event) => {
                if (name !== "price" || isDecimalInput(event.target.value)) {
                  field.onChange(event);
                }
              }}
              id={name}
              required
              disabled={disabled}
              placeholder={placeholder}
              className={`text-black ${className}`}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
export default CarInput;

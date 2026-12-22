import * as React from "react";
import {CalendarIcon} from "lucide-react";
import {format} from "date-fns";

import {Button} from "@/components/ui/button";
import {Calendar} from "@/components/ui/calendar";
import {Popover, PopoverContent, PopoverTrigger} from "@/components/ui/popover";
import {cn} from "@/lib/utils";

type DateFieldProps = {
  id?: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  min?: string;
  max?: string;
  required?: boolean;
  className?: string;
};

const parseDate = (value?: string) => {
  if (!value) return undefined;
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;

export function DateField({
  id,
  value,
  onChange,
  placeholder = "Pick a date",
  disabled,
  min,
  max,
  required,
  className,
}: DateFieldProps) {
  const [open, setOpen] = React.useState(false);
  const selected = parseDate(value);
  const minDate = parseDate(min);
  const maxDate = parseDate(max);

  return (
    <>
      {required ? (
        <input
          id={id}
          type="hidden"
          value={value ?? ""}
          required
          readOnly
        />
      ) : null}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            className={cn(
              "w-full justify-start text-left font-normal",
              !selected && "text-muted-foreground",
              className,
            )}
          >
            <CalendarIcon className="mr-2 h-4 w-4" />
            {selected ? format(selected, "PPP") : placeholder}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={selected}
            onSelect={(date) => {
              if (!date) return;
              onChange?.(toDateKey(date));
              setOpen(false);
            }}
            disabled={(date) =>
              Boolean(
                (minDate && date < minDate) ||
                  (maxDate && date > maxDate),
              )
            }
            initialFocus
          />
        </PopoverContent>
      </Popover>
    </>
  );
}

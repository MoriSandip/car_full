import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  useCreateDataDeletionRequestMutation,
  type DataDeletionTargetType,
} from "@/redux/features/settings/settingsApi";

const RequestSoftDeleteAction = ({
  targetType,
  targetId,
  recordLabel,
}: {
  targetType: DataDeletionTargetType;
  targetId: string;
  recordLabel: string;
}) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [createRequest, createState] = useCreateDataDeletionRequestMutation();

  const submit = async () => {
    try {
      const response = await createRequest({
        targetType,
        targetId,
        recordLabel,
        reason: reason.trim(),
      }).unwrap();
      const dependencies = response.data.dependencySummary ?? [];
      toast.warning(
        dependencies.length
          ? `Deletion request submitted. Warning: linked records found (${dependencies
              .map(({ label, count }) => `${count} ${label}`)
              .join(", ")})`
          : "Deletion request submitted to the Super Admin.",
      );
      setOpen(false);
      setReason("");
    } catch (error) {
      const message =
        error && typeof error === "object" && "data" in error
          ? String(
              (error as { data?: { message?: string } }).data?.message ??
                "Could not submit deletion request.",
            )
          : "Could not submit deletion request.";
      toast.error(message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="icon" variant="ghost" aria-label={`Request delete ${recordLabel}`}>
          <Trash2 className="h-4 w-4 text-red-600" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request record deletion</DialogTitle>
          <DialogDescription>
            This request is for <strong>{recordLabel}</strong>. A Super Admin must approve it. Records are soft deleted, never physically removed.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor={`delete-reason-${targetId}`}>Deletion reason *</Label>
          <textarea
            id={`delete-reason-${targetId}`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            minLength={10}
            maxLength={2000}
            required
            rows={4}
            className="w-full rounded-md border px-3 py-2 text-sm"
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" disabled={reason.trim().length < 10 || createState.isLoading} onClick={() => void submit()}>
            {createState.isLoading ? "Sending..." : "Send request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default RequestSoftDeleteAction;

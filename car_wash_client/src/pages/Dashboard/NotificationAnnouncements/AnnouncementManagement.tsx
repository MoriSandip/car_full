import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useCreateAnnouncementMutation,
  useGetAnnouncementsQuery,
  type Announcement,
} from "@/redux/features/notification/notificationApi";

export default function AnnouncementManagement() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [recipientType, setRecipientType] = useState<Announcement["recipientType"]>("All Users");
  const [error, setError] = useState("");
  const [createAnnouncement, createState] = useCreateAnnouncementMutation();
  const historyQuery = useGetAnnouncementsQuery();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!title.trim() || !description.trim()) {
      setError("Title and description are required.");
      return;
    }
    try {
      await createAnnouncement({
        title: title.trim(),
        description: description.trim(),
        recipientType,
      }).unwrap();
      setTitle("");
      setDescription("");
      setRecipientType("All Users");
    } catch (requestError) {
      const value = requestError as {data?: {message?: string}; message?: string};
      setError(value.data?.message || value.message || "Announcement could not be sent.");
    }
  };

  const formatDate = (value: string) =>
    new Date(value).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const announcements = historyQuery.data?.data ?? [];

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Announcement Management</h1>
        <p className="text-sm text-muted-foreground">Send role-based notifications and review delivery history.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Create Announcement</CardTitle></CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={submit}>
              <div className="space-y-2">
                <Label htmlFor="announcement-title">Notification Title *</Label>
                <Input id="announcement-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="announcement-description">Notification Description *</Label>
                <Textarea id="announcement-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={5000} rows={5} />
              </div>
              <div className="space-y-2">
                <Label>Recipient Type</Label>
                <Select value={recipientType} onValueChange={(value) => setRecipientType(value as Announcement["recipientType"])}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All Users">All Users</SelectItem>
                    <SelectItem value="Customers Only">Customers Only</SelectItem>
                    <SelectItem value="Workers Only">Workers Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
              <Button type="submit" disabled={createState.isLoading}>
                {createState.isLoading ? "Sending..." : "Send Notification"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Announcement History</CardTitle></CardHeader>
          <CardContent>
            {historyQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading announcements...</p>
            ) : announcements.length === 0 ? (
              <p className="text-sm text-muted-foreground">No announcements sent yet.</p>
            ) : (
              <div className="space-y-3">
                {announcements.map((announcement) => (
                  <div key={announcement._id} className="rounded-lg border border-slate-200 p-3">
                    <p className="font-semibold text-slate-900">{announcement.title}</p>
                    <p className="mt-1 text-sm text-slate-600">{announcement.description}</p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500">
                      <span>{announcement.recipientType}</span>
                      <span>{announcement.recipientCount} recipients</span>
                      <span>{announcement.status}</span>
                      <span>{formatDate(announcement.createdAt)}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      <span className="text-green-700">
                        Push sent: {announcement.delivery?.sent ?? 0}
                      </span>
                      <span className="text-amber-700">
                        Push pending: {announcement.delivery?.pending ?? 0}
                      </span>
                      <span className="text-red-700">
                        Push failed: {announcement.delivery?.failed ?? 0}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

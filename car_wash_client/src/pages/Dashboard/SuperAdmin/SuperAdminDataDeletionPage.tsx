import { useState } from "react";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  useApproveDataDeletionRequestMutation,
  useGetDataDeletionRequestsQuery,
  useRejectDataDeletionRequestMutation,
  type DataDeletionRequestStatus,
} from "@/redux/features/settings/settingsApi";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";

const SuperAdminDataDeletionPage = () => {
  const [status, setStatus] = useState<DataDeletionRequestStatus | "">("PENDING");
  const [cascadeByRequest, setCascadeByRequest] = useState<Record<string, boolean>>({});
  const [page, setPage] = useState(1);
  const requestsQuery = useGetDataDeletionRequestsQuery({
    status: status || undefined,
    page,
    limit: 25,
  });
  const [approveRequest, approveState] = useApproveDataDeletionRequestMutation();
  const [rejectRequest, rejectState] = useRejectDataDeletionRequestMutation();
  const result = requestsQuery.data?.data;
  const requests = result?.items ?? [];

  const approve = async (id: string) => {
    try {
      await approveRequest({ id, cascade: cascadeByRequest[id] === true }).unwrap();
      toast.success(
        cascadeByRequest[id] === true
          ? "Parent and linked child records were soft deleted."
          : "Parent record was soft deleted.",
      );
    } catch {
      toast.error("Could not approve deletion request.");
    }
  };

  const reject = async (id: string) => {
    try {
      await rejectRequest({ id }).unwrap();
      toast.success("Deletion request rejected.");
    } catch {
      toast.error("Could not reject deletion request.");
    }
  };

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <SuperAdminPageHeader title="Data deletion approvals" description="Approve or reject company deletion requests. Approval soft deletes only; no database record is permanently removed." />
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>Deletion requests</CardTitle>
            <select value={status} onChange={(event) => { setStatus(event.target.value as DataDeletionRequestStatus | ""); setPage(1); }} className="h-9 rounded-md border px-3 text-sm">
              <option value="">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {requestsQuery.isLoading ? <p className="py-6 text-sm text-slate-500">Loading...</p> : (
            <Table className="min-w-[1100px]">
              <TableHeader><TableRow><TableHead>Company</TableHead><TableHead>Record</TableHead><TableHead>Reason</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
              <TableBody>
                {requests.map((request) => {
                  const company = typeof request.companyId === "string" ? "Company" : request.companyId.name ?? "Company";
                  return (
                    <TableRow key={request._id}>
                      <TableCell>{company}</TableCell>
                      <TableCell>
                        {request.recordLabel}
                        <div className="text-xs text-slate-500">{request.targetType}: {request.targetId}</div>
                        {(request.dependencySummary ?? []).length > 0 ? (
                          <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
                            <strong>Linked records:</strong>{" "}
                            {request.dependencySummary.map(({ label, count }) => `${count} ${label}`).join(", ")}
                          </div>
                        ) : (
                          <div className="mt-2 text-xs text-emerald-700">No linked records detected.</div>
                        )}
                      </TableCell>
                      <TableCell className="max-w-md">{request.reason}</TableCell>
                      <TableCell>
                        {request.status}
                        {request.cascadeApproved ? (
                          <div className="mt-1 text-xs text-amber-800">
                            Cascade: {request.cascadeTargets?.length ?? 0} child records
                          </div>
                        ) : null}
                        {(request.cascadeTargets ?? []).length > 0 ? (
                          <details className="mt-1 text-xs text-slate-600">
                            <summary>View child record IDs</summary>
                            <div className="mt-1 max-h-24 max-w-xs overflow-auto break-all">
                              {request.cascadeTargets.map((target) => (
                                <div key={`${target.targetType}-${target.targetId}`}>
                                  {target.targetType}: {target.targetId}
                                </div>
                              ))}
                            </div>
                          </details>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right">
                        {request.status === "PENDING" ? (
                          <div className="flex justify-end gap-2">
                            {(request.dependencySummary ?? []).length > 0 ? (
                              <label className="mr-2 flex items-center gap-2 text-xs">
                                <input
                                  type="checkbox"
                                  checked={cascadeByRequest[request._id] === true}
                                  onChange={(event) =>
                                    setCascadeByRequest((current) => ({
                                      ...current,
                                      [request._id]: event.target.checked,
                                    }))
                                  }
                                />
                                Delete linked child records
                              </label>
                            ) : null}
                            <Button type="button" size="sm" disabled={approveState.isLoading} onClick={() => void approve(request._id)}><Check className="mr-2 h-4 w-4" /> Approve soft delete</Button>
                            <Button type="button" size="sm" variant="outline" disabled={rejectState.isLoading} onClick={() => void reject(request._id)}><X className="mr-2 h-4 w-4" /> Reject</Button>
                          </div>
                        ) : "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </main>
  );
};

export default SuperAdminDataDeletionPage;

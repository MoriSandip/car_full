import { Ban, CircleCheck, ShieldCheck, UserRound } from "lucide-react";

import { Badge } from "@/components/ui/badge";

import IconActionButton from "@/components/IconActionButton";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import {
  useGetAllUserQuery,
  useUpdateUserMutation,
} from "@/redux/features/user/user";
import type { User } from "@/types/ServiceType";
import ListImage from "@/components/ListImage";
import ListPagination from "@/components/ListPagination";

const AllUser = () => {
  const table = useServerTable("createdAt");
  const { data } = useGetAllUserQuery({
    page: table.page,
    limit: table.pageSize,
    sortBy: table.sortBy,
    sortOrder: table.sortOrder,
  });
  const [UpdateUser] = useUpdateUserMutation();
  const AllUserFromDb = Array.isArray(data?.data) ? data.data : [];
  const pageSize = data?.meta?.limit ?? table.pageSize;
  const totalItems = data?.meta?.total ?? AllUserFromDb.length;
  const totalPages = Math.max(1, data?.meta?.totalPages ?? Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(table.page, totalPages);

  const handleAdmin = (id: string) => {
    const data = {
      id,
      updateData: { role: "admin" },
    };
    UpdateUser(data);
  };

  const handleUser = (id: string) => {
    const data = {
      id,
      updateData: { role: "user" },
    };
    UpdateUser(data);
  };

  const handleBlock = (id: string) => {
    const data = {
      id,
      updateData: { userStatus: "blocked" },
    };
    UpdateUser(data);
  };
  const handleUnBlock = (id: string) => {
    const data = {
      id,
      updateData: { userStatus: "in-progress" },
    };
    UpdateUser(data);
  };
  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          User &amp; Admin Access
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Review account roles and control sign-in access by blocking or
          restoring accounts.
        </p>
      </header>
      <div className="flex flex-col  ">
        <main className="grid flex-1 items-start">
          <Tabs defaultValue="all">
          
            <TabsContent value="all">
              <Card >
                <CardHeader>
                  <CardTitle>All User Accounts</CardTitle>
                  <CardDescription>
                    View account roles and current access status.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto rounded-md border">
                  <Table className="min-w-[900px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[100px]">
                          <span className="sr-only">Image</span>
                        </TableHead>
                        <SortableTableHead label="Email" sortKey="email" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                        <SortableTableHead label="Status" sortKey="userStatus" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                        <SortableTableHead label="Role" sortKey="role" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                        <SortableTableHead label="Created at" sortKey="createdAt" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />

                        <TableHead>
                          <span className="sr-only">Actions</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {AllUserFromDb.map((user: User) => (
                        <TableRow key={user._id}>
                          <TableCell>
                            <ListImage
                              source={user?.imageUrl}
                              alt={`${user?.email || "User"} profile`}
                              className="h-12 w-12"
                            />
                          </TableCell>
                          <TableCell className="font-medium">
                            {user?.email}
                          </TableCell>
                          <TableCell>
                            {user.userStatus === "blocked" ||
                            user.userStatus === "block" ? (
                              <Badge className="bg-red-500">Block</Badge>
                            ) : (
                              <Badge variant="outline">Active</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            {user?.role === "admin" ? (
                              <Badge className="bg-green-500">Admin</Badge>
                            ) : (
                              <Badge variant="outline">user</Badge>
                            )}
                          </TableCell>

                          <TableCell>
                            {user?.createdAt?.split("T")[0]}
                          </TableCell>
                          <TableCell>
                            <div className="flex justify-end gap-1">
                              <SupportWriteAction>
                                <IconActionButton label={`Make ${user.role === "admin" ? "user" : "admin"}: ${user.email}`} onClick={() => user.role === "admin" ? handleUser(user._id) : handleAdmin(user._id)}>
                                  {user.role === "admin" ? <UserRound className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                                </IconActionButton>
                              </SupportWriteAction>
                              <SupportWriteAction>
                                <IconActionButton label={`${user.userStatus === "blocked" || user.userStatus === "block" ? "Unblock" : "Block"} ${user.email}`} onClick={() => user.userStatus === "blocked" || user.userStatus === "block" ? handleUnBlock(user._id) : handleBlock(user._id)}>
                                  {user.userStatus === "blocked" || user.userStatus === "block" ? <CircleCheck className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
                                </IconActionButton>
                              </SupportWriteAction>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                      {!AllUserFromDb.length && (
                        <TableRow>
                          <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                            No users found.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                  </div>
                </CardContent>
                <CardFooter>
                  <ListPagination
                    page={currentPage}
                    totalPages={totalPages}
                    totalItems={totalItems}
                    pageSize={pageSize}
                    itemLabel="users"
                    onPageChange={table.setPage}
                  />
                </CardFooter>
              </Card>
            </TabsContent>
          </Tabs>
        </main>
      </div>
    </div>
  );
};

export default AllUser;

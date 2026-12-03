export const isComplaintUnreadByAdmin = (
  lastCustomerMessageAt: Date | string,
  adminLastViewedAt?: Date | string | null,
) =>
  !adminLastViewedAt ||
  new Date(lastCustomerMessageAt).getTime() >
    new Date(adminLastViewedAt).getTime();

export const hasUnreadAdminUpdate = (
  adminLastViewedAt?: Date | string | null,
  lastAdminActivityAt?: Date | string | null,
  customerLastViewedAt?: Date | string | null,
) => {
  const lastAdminUpdate = Math.max(
    adminLastViewedAt ? new Date(adminLastViewedAt).getTime() : 0,
    lastAdminActivityAt ? new Date(lastAdminActivityAt).getTime() : 0,
  );
  return (
    lastAdminUpdate >
    (customerLastViewedAt ? new Date(customerLastViewedAt).getTime() : 0)
  );
};

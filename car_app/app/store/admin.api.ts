import {api} from './api';
import type {WorkerRatings} from './types';

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data: T;
};

type PageResponse<T> = {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    unread?: number;
  };
};

export type AdminPermission = {view: boolean; manage: boolean};
export type AdminPermissionModule =
  | 'dashboard'
  | 'societies'
  | 'flats'
  | 'cars'
  | 'customers'
  | 'bookings'
  | 'workers'
  | 'attendancePayroll'
  | 'services'
  | 'memberships'
  | 'payments'
  | 'offers'
  | 'reports'
  | 'inventory'
  | 'support'
  | 'users'
  | 'settings';

export type AdminAccess = {
  isSuperAdmin: boolean;
  role: {_id: string; name: string} | null;
  permissions: Record<AdminPermissionModule, AdminPermission>;
  features?: Partial<Record<AdminPermissionModule, boolean>> | null;
  supportMode?: boolean;
  supportPage?: AdminPermissionModule;
  supportEditAllowed?: boolean;
};

export const canViewAdminModule = (
  access: AdminAccess | undefined,
  module: AdminPermissionModule,
) => {
  if (!access || (access.isSuperAdmin && !access.supportMode)) return false;
  if (access.features?.[module] === false) return false;
  const permission = access.permissions[module];
  return Boolean(permission?.view || permission?.manage);
};

export const canManageAdminModule = (
  access: AdminAccess | undefined,
  module: AdminPermissionModule,
) => {
  if (!canViewAdminModule(access, module)) return false;
  if (access?.supportMode) {
    return (
      access.supportEditAllowed === true && access.supportPage === module
    );
  }
  return access?.permissions[module].manage === true;
};

export type AdminSociety = {
  _id: string;
  name: string;
  status?: string;
  isDeleted?: boolean;
};

export type AdminWorkerRatingSummary = {
  _id: string;
  name: string;
  email: string;
  phone: string;
  status: string;
  averageRating: number;
  ratingCount: number;
};

type AdminWorkerListResponse = {
  success: boolean;
  data: AdminWorkerRatingSummary[];
  meta?: {page?: number; limit?: number; total?: number; totalPage?: number};
};

export type ComplaintCategory =
  | 'Booking'
  | 'Payment'
  | 'Service quality'
  | 'Membership'
  | 'Other';
export type ComplaintStatus = 'Open' | 'InProgress' | 'Resolved' | 'Closed';
export type ComplaintPriority = 'Low' | 'Normal' | 'High';

export type AdminComplaintMessage = {
  _id: string;
  senderRole: 'CUSTOMER' | 'ADMIN';
  senderId: string | {name?: string};
  message: string;
  createdAt: string;
};

export type AdminComplaint = {
  _id: string;
  ticketNo: string;
  customerId:
    | string
    | {_id: string; name?: string; email?: string; phone?: string};
  bookingId:
    | string
    | {
        _id: string;
        bookingDate?: string;
        bookingTime?: string;
        serviceNameSnapshot?: string;
      }
    | null;
  category: ComplaintCategory;
  subject: string;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  messages: AdminComplaintMessage[];
  lastMessageAt: string;
  isNewForAdmin?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type InventoryUnit =
  | 'ml'
  | 'L'
  | 'g'
  | 'kg'
  | 'piece'
  | 'pack'
  | 'bottle'
  | 'box'
  | 'other';

export type InventoryItem = {
  _id: string;
  sku: string;
  name: string;
  category: string;
  unit: InventoryUnit;
  defaultUnitCost: number;
  reorderLevel: number;
  isActive: boolean;
};

export type InventorySupplier = {
  _id: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  isActive: boolean;
};

export type InventoryStockRow = InventoryItem & {
  itemId: string;
  quantity: number;
  averageUnitCost: number;
  stockValue: number;
  lowStock: boolean;
};

export type InventoryStock = {
  societyId: string;
  summary: {
    itemCount: number;
    lowStockCount: number;
    totalStockValue: number;
  };
  data: InventoryStockRow[];
};

export type InventoryOrderLine = {
  _id: string;
  itemId: string;
  itemNameSnapshot: string;
  skuSnapshot: string;
  unitSnapshot: string;
  orderedQuantity: number;
  receivedQuantity: number;
  unitCost: number;
};

export type InventoryPurchaseOrder = {
  _id: string;
  orderNumber: string;
  societyId: string | {name?: string};
  supplierId: string | {name?: string};
  status: 'Draft' | 'Ordered' | 'PartiallyReceived' | 'Received' | 'Cancelled';
  lines: InventoryOrderLine[];
  expectedAt?: string | null;
  placedAt?: string | null;
  receivedAt?: string | null;
  notes?: string;
  createdAt: string;
};

export type InventoryLedgerEntry = {
  _id: string;
  type: 'Receipt' | 'Purchase' | 'Consumption' | 'Adjustment';
  quantityDelta: number;
  quantityBefore: number;
  quantityAfter: number;
  unitCost: number;
  note?: string;
  createdAt: string;
  itemId: string | {name?: string; sku?: string; unit?: string};
  performedBy?: string | {name?: string};
};

export const inventoryUnits: InventoryUnit[] = [
  'ml',
  'L',
  'g',
  'kg',
  'piece',
  'pack',
  'bottle',
  'box',
  'other',
];

export const adminApi = api.injectEndpoints({
  endpoints: builder => ({
    getMyAdminAccess: builder.query<ApiResponse<AdminAccess>, void>({
      query: () => '/settings/me/access',
      providesTags: ['AdminAccess'],
    }),
    getAdminSocieties: builder.query<ApiResponse<AdminSociety[]>, void>({
      query: () => '/societies',
      providesTags: ['Societies'],
    }),
    getAdminWorkersForRatings: builder.query<AdminWorkerListResponse, void>({
      query: () => ({url: '/workers', params: {page: 1, limit: 100}}),
      providesTags: ['WorkerRatings'],
    }),
    getAdminWorkerRatings: builder.query<
      ApiResponse<WorkerRatings>,
      string
    >({
      query: workerId => `/workers/${workerId}/ratings`,
      providesTags: (_result, _error, workerId) => [
        {type: 'WorkerRatings', id: workerId},
      ],
    }),
    getAdminComplaints: builder.query<
      ApiResponse<PageResponse<AdminComplaint>>,
      {
        page: number;
        limit: number;
        status?: ComplaintStatus;
        category?: ComplaintCategory;
        search?: string;
      }
    >({
      query: params => ({url: '/complaints', params}),
      providesTags: result =>
        result
          ? [
              ...result.data.data.map(({_id}) => ({
                type: 'Complaints' as const,
                id: _id,
              })),
              {type: 'Complaints' as const, id: 'ADMIN_LIST'},
            ]
          : [{type: 'Complaints' as const, id: 'ADMIN_LIST'}],
    }),
    getAdminComplaint: builder.query<ApiResponse<AdminComplaint>, string>({
      query: id => `/complaints/${id}`,
      providesTags: (_result, _error, id) => [{type: 'Complaints', id}],
    }),
    markAdminComplaintViewed: builder.mutation<
      ApiResponse<AdminComplaint>,
      string
    >({
      query: id => ({url: `/complaints/${id}/viewed`, method: 'POST'}),
      invalidatesTags: (_result, _error, id) => [
        {type: 'Complaints', id},
        {type: 'Complaints', id: 'ADMIN_LIST'},
      ],
    }),
    replyToAdminComplaint: builder.mutation<
      ApiResponse<AdminComplaint>,
      {
        id: string;
        message: string;
        status?: ComplaintStatus;
        priority?: ComplaintPriority;
      }
    >({
      query: ({id, ...body}) => ({
        url: `/complaints/${id}/replies`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, _error, {id}) => [
        {type: 'Complaints', id},
        {type: 'Complaints', id: 'ADMIN_LIST'},
      ],
    }),
    updateAdminComplaint: builder.mutation<
      ApiResponse<AdminComplaint>,
      {id: string; status: ComplaintStatus; priority: ComplaintPriority}
    >({
      query: ({id, ...body}) => ({
        url: `/complaints/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (_result, _error, {id}) => [
        {type: 'Complaints', id},
        {type: 'Complaints', id: 'ADMIN_LIST'},
      ],
    }),
    getInventoryItems: builder.query<ApiResponse<InventoryItem[]>, void>({
      query: () => '/inventory/items',
      providesTags: ['Inventory'],
    }),
    createInventoryItem: builder.mutation<
      ApiResponse<InventoryItem>,
      Omit<InventoryItem, '_id' | 'isActive'>
    >({
      query: body => ({url: '/inventory/items', method: 'POST', body}),
      invalidatesTags: ['Inventory'],
    }),
    updateInventoryItem: builder.mutation<
      ApiResponse<InventoryItem>,
      {id: string; body: Partial<Omit<InventoryItem, '_id'>>}
    >({
      query: ({id, body}) => ({
        url: `/inventory/items/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['Inventory'],
    }),
    getInventorySuppliers: builder.query<
      ApiResponse<InventorySupplier[]>,
      void
    >({
      query: () => '/inventory/suppliers',
      providesTags: ['Inventory'],
    }),
    createInventorySupplier: builder.mutation<
      ApiResponse<InventorySupplier>,
      Omit<InventorySupplier, '_id' | 'isActive'>
    >({
      query: body => ({url: '/inventory/suppliers', method: 'POST', body}),
      invalidatesTags: ['Inventory'],
    }),
    updateInventorySupplier: builder.mutation<
      ApiResponse<InventorySupplier>,
      {id: string; body: Partial<Omit<InventorySupplier, '_id'>>}
    >({
      query: ({id, body}) => ({
        url: `/inventory/suppliers/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['Inventory'],
    }),
    getInventoryStock: builder.query<
      ApiResponse<InventoryStock>,
      {societyId: string}
    >({
      query: params => ({url: '/inventory/stock', params}),
      providesTags: ['Inventory'],
    }),
    adjustInventoryStock: builder.mutation<
      ApiResponse<InventoryLedgerEntry>,
      {
        societyId: string;
        itemId: string;
        type: 'Receipt' | 'Consumption' | 'Adjustment';
        quantity: number;
        unitCost?: number;
        note?: string;
      }
    >({
      query: body => ({url: '/inventory/stock/adjust', method: 'POST', body}),
      invalidatesTags: ['Inventory'],
    }),
    getInventoryLedger: builder.query<
      ApiResponse<PageResponse<InventoryLedgerEntry>>,
      {societyId: string; itemId?: string; page: number; limit: number}
    >({
      query: params => ({url: '/inventory/ledger', params}),
      providesTags: ['Inventory'],
    }),
    getInventoryOrders: builder.query<
      ApiResponse<PageResponse<InventoryPurchaseOrder>>,
      {
        societyId?: string;
        status?: InventoryPurchaseOrder['status'];
        page: number;
        limit: number;
      }
    >({
      query: params => ({url: '/inventory/orders', params}),
      providesTags: ['Inventory'],
    }),
    createInventoryOrder: builder.mutation<
      ApiResponse<InventoryPurchaseOrder>,
      {
        societyId: string;
        supplierId: string;
        expectedAt?: string;
        notes?: string;
        lines: {itemId: string; quantity: number; unitCost: number}[];
      }
    >({
      query: body => ({url: '/inventory/orders', method: 'POST', body}),
      invalidatesTags: ['Inventory'],
    }),
    placeInventoryOrder: builder.mutation<
      ApiResponse<InventoryPurchaseOrder>,
      string
    >({
      query: id => ({url: `/inventory/orders/${id}/place`, method: 'PATCH'}),
      invalidatesTags: ['Inventory'],
    }),
    receiveInventoryOrder: builder.mutation<
      ApiResponse<InventoryPurchaseOrder>,
      {id: string; lines: {itemId: string; quantity: number}[]}
    >({
      query: ({id, lines}) => ({
        url: `/inventory/orders/${id}/receive`,
        method: 'POST',
        body: {lines},
      }),
      invalidatesTags: ['Inventory'],
    }),
    cancelInventoryOrder: builder.mutation<
      ApiResponse<InventoryPurchaseOrder>,
      string
    >({
      query: id => ({url: `/inventory/orders/${id}/cancel`, method: 'PATCH'}),
      invalidatesTags: ['Inventory'],
    }),
  }),
});

export const {
  useGetMyAdminAccessQuery,
  useGetAdminSocietiesQuery,
  useGetAdminWorkersForRatingsQuery,
  useGetAdminWorkerRatingsQuery,
  useGetAdminComplaintsQuery,
  useGetAdminComplaintQuery,
  useMarkAdminComplaintViewedMutation,
  useReplyToAdminComplaintMutation,
  useUpdateAdminComplaintMutation,
  useGetInventoryItemsQuery,
  useCreateInventoryItemMutation,
  useUpdateInventoryItemMutation,
  useGetInventorySuppliersQuery,
  useCreateInventorySupplierMutation,
  useUpdateInventorySupplierMutation,
  useGetInventoryStockQuery,
  useAdjustInventoryStockMutation,
  useGetInventoryLedgerQuery,
  useGetInventoryOrdersQuery,
  useCreateInventoryOrderMutation,
  usePlaceInventoryOrderMutation,
  useReceiveInventoryOrderMutation,
  useCancelInventoryOrderMutation,
} = adminApi;

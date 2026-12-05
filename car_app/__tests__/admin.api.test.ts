import {configureStore} from '@reduxjs/toolkit';
import authReducer, {setCredentials} from '../app/store/auth.slice';
import {adminApi, canManageAdminModule, canViewAdminModule} from '../app/store/admin.api';
import type {
  AdminAccess,
  AdminPermission,
  AdminPermissionModule,
} from '../app/store/admin.api';
import {api} from '../app/store/api';

const modules: AdminPermissionModule[] = [
  'dashboard',
  'societies',
  'flats',
  'cars',
  'customers',
  'bookings',
  'workers',
  'attendancePayroll',
  'services',
  'memberships',
  'payments',
  'offers',
  'reports',
  'inventory',
  'support',
  'users',
  'settings',
];

const accessWith = (
  overrides: Partial<Record<AdminPermissionModule, AdminPermission>> = {},
): AdminAccess => ({
  isSuperAdmin: false,
  role: {_id: 'admin-role', name: 'Admin'},
  permissions: Object.fromEntries(
    modules.map(module => [
      module,
      overrides[module] ?? {view: false, manage: false},
    ]),
  ) as Record<AdminPermissionModule, AdminPermission>,
});

const createTestStore = () =>
  configureStore({
    reducer: {
      auth: authReducer,
      [api.reducerPath]: api.reducer,
    },
    middleware: getDefaultMiddleware =>
      getDefaultMiddleware().concat(api.middleware),
    enhancers: getDefaultEnhancers => getDefaultEnhancers({autoBatch: false}),
  });

describe('admin mobile permissions', () => {
  it('requires module access and an enabled company feature', () => {
    const inventoryAccess = accessWith({
      inventory: {view: true, manage: false},
    });

    expect(canViewAdminModule(inventoryAccess, 'inventory')).toBe(true);
    expect(canManageAdminModule(inventoryAccess, 'inventory')).toBe(false);
    expect(
      canViewAdminModule(
        {...inventoryAccess, features: {inventory: false}},
        'inventory',
      ),
    ).toBe(false);
  });

  it('limits support-mode access to its granted page and edit level', () => {
    const supportAccess: AdminAccess = {
      ...accessWith({support: {view: true, manage: true}}),
      isSuperAdmin: true,
      supportMode: true,
      supportPage: 'support',
      supportEditAllowed: false,
    };

    expect(canViewAdminModule(supportAccess, 'support')).toBe(true);
    expect(canManageAdminModule(supportAccess, 'support')).toBe(false);
    expect(canViewAdminModule(supportAccess, 'inventory')).toBe(false);
  });
});

describe('admin mobile API', () => {
  let store: ReturnType<typeof createTestStore>;
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    store = createTestStore();
    store.dispatch(
      setCredentials({
        token: 'admin-test-token',
        user: {
          _id: 'admin-1',
          name: 'Test Admin',
          email: 'admin@example.com',
          role: 'ADMIN',
        },
      }),
    );
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    store.dispatch(api.util.resetApiState());
    fetchMock.mockRestore();
  });

  it('uses the web complaint query and inventory order contracts', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {data: [], meta: {page: 2, limit: 20, total: 0, totalPages: 0}},
          }),
          {status: 200, headers: {'content-type': 'application/json'}},
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({success: true, data: {_id: 'order-1'}}),
          {status: 201, headers: {'content-type': 'application/json'}},
        ),
      );

    const complaints = store.dispatch(
      adminApi.endpoints.getAdminComplaints.initiate({
        page: 2,
        limit: 20,
        status: 'Open',
      }),
    );
    await complaints.unwrap();
    await store
      .dispatch(
        adminApi.endpoints.createInventoryOrder.initiate({
          societyId: 'society-1',
          supplierId: 'supplier-1',
          lines: [{itemId: 'item-1', quantity: 3, unitCost: 25}],
        }),
      )
      .unwrap();

    const complaintRequest = fetchMock.mock.calls[0][0] as Request;
    expect(complaintRequest.url).toContain('/api/v1/complaints?');
    expect(complaintRequest.url).toContain('page=2');
    expect(complaintRequest.url).toContain('status=Open');

    const orderRequest = fetchMock.mock.calls[1][0] as Request;
    expect(orderRequest.url).toContain('/api/v1/inventory/orders');
    expect(orderRequest.method).toBe('POST');
    await expect(orderRequest.clone().json()).resolves.toEqual({
      societyId: 'society-1',
      supplierId: 'supplier-1',
      lines: [{itemId: 'item-1', quantity: 3, unitCost: 25}],
    });
    complaints.unsubscribe();
  });
});

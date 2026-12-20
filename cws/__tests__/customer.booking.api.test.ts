import { configureStore } from '@reduxjs/toolkit';
import authReducer, { setCredentials } from '../app/store/auth.slice';
import { api } from '../app/store/api';
import { customerApi } from '../app/store/customer.api';
import { workerApi } from '../app/store/worker.api';
import {
  getRequestUiSnapshot,
  resolveApiConfirmation,
  subscribeToRequestUi,
} from '../app/store/request-ui';
import type { CustomerBookingPayload } from '../app/store/customer.api';
import { createImageUploadFormData } from '../app/utils/mobile-image';

const createTestStore = () =>
  configureStore({
    reducer: {
      auth: authReducer,
      [api.reducerPath]: api.reducer,
    },
    middleware: getDefaultMiddleware =>
      getDefaultMiddleware().concat(api.middleware),
    enhancers: getDefaultEnhancers => getDefaultEnhancers({ autoBatch: false }),
  });

describe('customer booking API', () => {
  let store: ReturnType<typeof createTestStore>;
  let fetchMock: jest.SpyInstance;
  let unsubscribeConfirmation: () => void;

  beforeEach(() => {
    unsubscribeConfirmation = subscribeToRequestUi(() => {
      const confirmation = getRequestUiSnapshot().confirmation;
      if (confirmation) {
        resolveApiConfirmation(confirmation.id, true);
      }
    });
    store = createTestStore();
    store.dispatch(
      setCredentials({
        token: 'customer-test-token',
        user: {
          _id: 'customer-1',
          name: 'Test Customer',
          email: 'customer@example.com',
          role: 'CUSTOMER',
        },
      }),
    );
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    jest.useRealTimers();
    store.dispatch(api.util.resetApiState());
    fetchMock.mockRestore();
    unsubscribeConfirmation();
  });

  it('loads customer booking history filtered by wash type', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            data: [{ _id: 'booking-1', status: 'Pending' }],
            meta: { page: 1, limit: 100, total: 1, totalPage: 1 },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const request = store.dispatch(
      customerApi.endpoints.getMyBookings.initiate({
        page: 1,
        limit: 20,
        paymentType: 'Membership',
      }),
    );
    const result = await request.unwrap();
    request.unsubscribe();

    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain('/api/v1/bookings/mine');
    expect(fetchRequest.url).toContain('paymentType=Membership');
    expect(fetchRequest.headers.get('authorization')).toBe(
      'Bearer customer-test-token',
    );
    expect(result.data).toEqual([{ _id: 'booking-1', status: 'Pending' }]);
  });

  it('loads customer booking times from booking availability', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: [{ _id: 'slot-1', startTime: '09:00', isBooked: 'available' }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const request = store.dispatch(
      customerApi.endpoints.getAvailableSlots.initiate({
        serviceId: '507f1f77bcf86cd799439014',
        societyId: '507f1f77bcf86cd799439011',
        from: '2026-10-31',
        to: '2026-10-31',
      }),
    );
    const result = await request.unwrap();
    request.unsubscribe();

    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain('/api/v1/bookings/availability');
    expect(fetchRequest.url).toContain('societyId=507f1f77bcf86cd799439011');
    expect(result.data[0]._id).toBe('slot-1');
  });

  it('submits the customer response to an alternative schedule offer', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: { _id: 'booking-1', scheduleOffer: { status: 'Accepted' } },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    await store
      .dispatch(
        customerApi.endpoints.respondToBookingScheduleOffer.initiate({
          id: 'booking-1',
          decision: 'accept',
        }),
      )
      .unwrap();

    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain(
      '/api/v1/bookings/booking-1/schedule-offer/response',
    );
    expect(fetchRequest.method).toBe('PATCH');
    await expect(fetchRequest.json()).resolves.toEqual({decision: 'accept'});
  });

  it('does not block the app while a screen data query is pending', async () => {
    let resolveFetch: ((response: Response) => void) | undefined;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>(resolve => {
          resolveFetch = resolve;
        }),
    );

    const request = store.dispatch(
      customerApi.endpoints.getMyBookings.initiate(),
    );
    await new Promise<void>(resolve => setImmediate(resolve));

    expect(getRequestUiSnapshot().activeRequests).toBe(0);
    resolveFetch?.(
      new Response(JSON.stringify({ success: true, data: { data: [] } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await request.unwrap();
    request.unsubscribe();
  });

  it('ends a mutation that never receives a response', async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementationOnce(() => new Promise<Response>(() => {}));

    const request = store.dispatch(
      customerApi.endpoints.createCustomerBooking.initiate({
        societyId: '507f1f77bcf86cd799439011',
        flatId: '507f1f77bcf86cd799439012',
        carId: '507f1f77bcf86cd799439013',
        serviceId: '507f1f77bcf86cd799439014',
        slotId: '507f1f77bcf86cd799439015',
        bookingDate: '2026-10-31',
        bookingTime: '09:30',
        paymentType: 'Individual',
      }),
    );

    await jest.advanceTimersByTimeAsync(15_000);
    await expect(request.unwrap()).rejects.toBeDefined();
    expect(getRequestUiSnapshot().activeRequests).toBe(0);

    jest.useRealTimers();
  });

  it('loads the signed-in customer payment history with method filters', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: [{ _id: 'cash-payment-1', provider: 'Cash', status: 'Paid' }],
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const request = store.dispatch(
      customerApi.endpoints.getMyPaymentTransactions.initiate({
        page: 1,
        provider: 'Cash',
      }),
    );
    const result = await request.unwrap();
    request.unsubscribe();

    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain('/api/v1/payment/my-transactions');
    expect(fetchRequest.url).toContain('provider=Cash');
    expect(fetchRequest.headers.get('authorization')).toBe(
      'Bearer customer-test-token',
    );
    expect(result.data[0].provider).toBe('Cash');
  });

  it('submits a multi-day worker leave request', async () => {
    store.dispatch(
      setCredentials({
        token: 'worker-test-token',
        user: {
          _id: 'worker-1',
          name: 'Test Worker',
          email: 'worker@example.com',
          role: 'WORKER',
        },
      }),
    );
    const payload = {
      startDate: '2026-12-01',
      endDate: '2026-12-03',
      leaveType: 'Unpaid' as const,
      halfDay: false,
      reason: 'Personal leave',
    };
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: { _id: 'leave-1', ...payload, status: 'Pending' },
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      ),
    );

    await store
      .dispatch(workerApi.endpoints.requestLeave.initiate(payload))
      .unwrap();
    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain('/api/v1/workers/leaves');
    expect(fetchRequest.method).toBe('POST');
    expect(await fetchRequest.clone().json()).toEqual(payload);
    expect(fetchRequest.headers.get('authorization')).toBe(
      'Bearer worker-test-token',
    );
  });

  it('loads a worker payslip from the private payroll endpoint', async () => {
    store.dispatch(
      setCredentials({
        token: 'worker-test-token',
        user: {
          _id: 'worker-1',
          name: 'Test Worker',
          email: 'worker@example.com',
          role: 'WORKER',
        },
      }),
    );
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: [
            {
              _id: 'payroll-1',
              periodStart: '2026-10-01',
              periodEnd: '2026-10-31',
              netPay: 25000,
              status: 'Paid',
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const response = await store
      .dispatch(workerApi.endpoints.getMyPayroll.initiate())
      .unwrap();
    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain('/api/v1/workers/payroll/mine');
    expect(fetchRequest.headers.get('authorization')).toBe(
      'Bearer worker-test-token',
    );
    expect(response.data[0].netPay).toBe(25000);
  });

  it('posts the active Booking API individual-booking fields', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: { _id: 'booking-1', status: 'Pending' },
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      ),
    );

    const payload: CustomerBookingPayload = {
      societyId: '507f1f77bcf86cd799439011',
      flatId: '507f1f77bcf86cd799439012',
      carId: '507f1f77bcf86cd799439013',
      serviceId: '507f1f77bcf86cd799439014',
      slotId: '507f1f77bcf86cd799439015',
      bookingDate: '2026-10-31',
      bookingTime: '09:30',
      paymentType: 'Individual' as const,
    };

    await store
      .dispatch(customerApi.endpoints.createCustomerBooking.initiate(payload))
      .unwrap();

    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain('/api/v1/bookings');
    expect(fetchRequest.method).toBe('POST');
    expect(await fetchRequest.clone().json()).toEqual(payload);
  });

  it('submits a booking date range in one batch request', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: { created: [], failures: [] },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const bookings: CustomerBookingPayload[] = Array.from(
      { length: 20 },
      (_, index) => ({
        societyId: '507f1f77bcf86cd799439011',
        flatId: '507f1f77bcf86cd799439012',
        carId: '507f1f77bcf86cd799439013',
        serviceId: '507f1f77bcf86cd799439014',
        slotId: '507f1f77bcf86cd799439015',
        bookingDate: `2026-11-${String(index + 1).padStart(2, '0')}`,
        bookingTime: '09:30',
        paymentType: 'Individual',
      }),
    );

    await store
      .dispatch(
        customerApi.endpoints.createCustomerBookingsBatch.initiate({bookings}),
      )
      .unwrap();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain('/api/v1/bookings/batch');
    expect(await fetchRequest.clone().json()).toEqual({bookings});
  });

  it('submits a flexible availability window without forcing a booking time', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {created: [], failures: []},
        }),
        {status: 200, headers: {'content-type': 'application/json'}},
      ),
    );

    const booking: CustomerBookingPayload = {
      societyId: '507f1f77bcf86cd799439011',
      flatId: '507f1f77bcf86cd799439012',
      carId: '507f1f77bcf86cd799439013',
      serviceId: '507f1f77bcf86cd799439014',
      bookingDate: '2026-11-01',
      schedulingPreference: 'Window',
      preferredTimeStart: '07:00',
      preferredTimeEnd: '10:00',
      paymentType: 'Individual',
    };

    await store
      .dispatch(
        customerApi.endpoints.createCustomerBookingsBatch.initiate({
          bookings: [booking],
        }),
      )
      .unwrap();

    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(await fetchRequest.clone().json()).toEqual({
      bookings: [booking],
    });
  });

  it('posts cash as the payment method for an individual booking', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: { _id: 'booking-cash', status: 'Pending' },
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      ),
    );

    const payload: CustomerBookingPayload = {
      societyId: '507f1f77bcf86cd799439011',
      flatId: '507f1f77bcf86cd799439012',
      carId: '507f1f77bcf86cd799439013',
      serviceId: '507f1f77bcf86cd799439014',
      slotId: '507f1f77bcf86cd799439015',
      bookingDate: '2026-11-18',
      bookingTime: '09:30',
      paymentType: 'Individual',
      paymentMethod: 'Cash',
    };

    await store
      .dispatch(customerApi.endpoints.createCustomerBooking.initiate(payload))
      .unwrap();

    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(await fetchRequest.clone().json()).toEqual(payload);
  });

  it('records cash collection status as part of worker task completion', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: { _id: 'booking-cash', paymentStatus: 'Paid' },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    await store
      .dispatch(
        workerApi.endpoints.performWorkAction.initiate({
          bookingId: 'booking-cash',
          action: 'done',
          cashReceived: true,
        }),
      )
      .unwrap();

    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain(
      '/api/v1/workers/assigned-bookings/booking-cash/work-action',
    );
    expect(fetchRequest.method).toBe('PATCH');
    await expect(fetchRequest.json()).resolves.toEqual({
      action: 'done',
      cashReceived: true,
    });
  });

  it('posts a membership booking with the selected membership ID', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: { _id: 'booking-2', status: 'Confirmed' },
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      ),
    );

    const payload: CustomerBookingPayload = {
      societyId: '507f1f77bcf86cd799439011',
      flatId: '507f1f77bcf86cd799439012',
      carId: '507f1f77bcf86cd799439013',
      serviceId: '507f1f77bcf86cd799439014',
      slotId: '507f1f77bcf86cd799439015',
      bookingDate: '2026-11-03',
      bookingTime: '09:30',
      paymentType: 'Membership',
      membershipId: '507f1f77bcf86cd799439016',
    };

    await store
      .dispatch(customerApi.endpoints.createCustomerBooking.initiate(payload))
      .unwrap();

    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(await fetchRequest.clone().json()).toEqual(payload);
  });

  it('loads customer-owned memberships only', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: [{ _id: 'membership-1', status: 'Active' }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const request = store.dispatch(
      customerApi.endpoints.getMyMemberships.initiate(),
    );
    const result = await request.unwrap();
    request.unsubscribe();

    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain('/api/v1/memberships/mine');
    expect(result.data).toEqual([{ _id: 'membership-1', status: 'Active' }]);
  });

  it('uploads car images through the authenticated server endpoint', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: { url: 'https://images.example/car.jpg' },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const formData = createImageUploadFormData({
      uri: 'content://photo/car.jpg',
      fileName: 'car.jpg',
      type: 'image/jpeg',
    });

    await store
      .dispatch(
        customerApi.endpoints.uploadImage.initiate(formData),
      )
      .unwrap();

    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain('/api/v1/uploads/images');
    expect(fetchRequest.headers.get('authorization')).toBe(
      'Bearer customer-test-token',
    );
    expect(fetchRequest.headers.get('content-type')).toMatch(
      /^multipart\/form-data; boundary=/,
    );
    expect(
      (fetchRequest as Request & { body: unknown }).body,
    ).not.toBeNull();
  });

  it('creates a society without waiting for an extra confirmation', async () => {
    unsubscribeConfirmation();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: { _id: 'society-1', name: 'Test Society' },
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      ),
    );

    const request = store.dispatch(
      customerApi.endpoints.createCustomerSociety.initiate({
        name: 'Test Society',
        address: '1 Test Road',
        city: 'Test City',
      }),
    );
    await new Promise<void>(resolve => setImmediate(resolve));

    const confirmation = getRequestUiSnapshot().confirmation;
    const confirmationRequested = Boolean(confirmation);
    if (confirmation) resolveApiConfirmation(confirmation.id, true);
    await request.unwrap();

    expect(confirmationRequested).toBe(false);
    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain('/api/v1/societies');
    expect(fetchRequest.method).toBe('POST');
    expect(await fetchRequest.clone().json()).toEqual({
      name: 'Test Society',
      address: '1 Test Road',
      city: 'Test City',
    });
  });

  it('starts membership purchase through the customer-only route', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: { _id: 'membership-1', paymentStatus: 'Pending' },
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      ),
    );

    const payload = {
      carId: '507f1f77bcf86cd799439013',
      planId: '507f1f77bcf86cd799439014',
      offerId: '507f1f77bcf86cd799439015',
    };
    await store
      .dispatch(customerApi.endpoints.purchaseMembership.initiate(payload))
      .unwrap();

    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain('/api/v1/memberships/purchase');
    expect(fetchRequest.method).toBe('POST');
    expect(await fetchRequest.clone().json()).toEqual(payload);
  });

  it('does not send a delete mutation when its confirmation is cancelled', async () => {
    unsubscribeConfirmation();
    unsubscribeConfirmation = subscribeToRequestUi(() => {
      const confirmation = getRequestUiSnapshot().confirmation;
      if (confirmation) {
        resolveApiConfirmation(confirmation.id, false);
      }
    });

    const request = store.dispatch(
      customerApi.endpoints.deleteCustomerCar.initiate('car-1'),
    );

    await expect(request.unwrap()).rejects.toMatchObject({
      error: 'ACTION_CANCELLED',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

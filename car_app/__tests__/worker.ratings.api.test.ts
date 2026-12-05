import {configureStore} from '@reduxjs/toolkit';
import authReducer, {setCredentials} from '../app/store/auth.slice';
import {api} from '../app/store/api';
import {workerApi} from '../app/store/worker.api';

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

describe('worker rating API', () => {
  let store: ReturnType<typeof createTestStore>;
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    store = createTestStore();
    store.dispatch(
      setCredentials({
        token: 'rating-test-token',
        user: {
          _id: 'worker-1',
          name: 'Test Worker',
          email: 'worker@example.com',
          role: 'WORKER',
        },
      }),
    );
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    store.dispatch(api.util.resetApiState());
    fetchMock.mockRestore();
  });

  it('requests ratings for the worker assigned to a customer booking', async () => {
    store.dispatch(
      setCredentials({
        token: 'customer-rating-token',
        user: {
          _id: 'customer-1',
          name: 'Test Customer',
          email: 'customer@example.com',
          role: 'CUSTOMER',
        },
      }),
    );
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            workerId: 'worker-1',
            averageRating: 4.5,
            ratingCount: 2,
            ratings: [],
          },
        }),
        {status: 200, headers: {'content-type': 'application/json'}},
      ),
    );

    const request = store.dispatch(
      workerApi.endpoints.getWorkerRatings.initiate({
        workerId: 'worker-1',
        bookingId: 'booking-1',
      }),
    );
    await request.unwrap();

    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain('/api/v1/workers/worker-1/ratings');
    expect(fetchRequest.url).toContain('bookingId=booking-1');
    expect(fetchRequest.headers.get('authorization')).toBe(
      'Bearer customer-rating-token',
    );
    request.unsubscribe();
  });

  it('loads the signed-in worker’s own ratings', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {workerId: 'worker-1', averageRating: 0, ratingCount: 0, ratings: []},
        }),
        {status: 200, headers: {'content-type': 'application/json'}},
      ),
    );

    await store
      .dispatch(workerApi.endpoints.getMyWorkerRatings.initiate())
      .unwrap();

    const fetchRequest = fetchMock.mock.calls[0][0] as Request;
    expect(fetchRequest.url).toContain('/api/v1/workers/ratings/me');
  });
});

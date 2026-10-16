import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestStore {
  requestId: string;
  userId?: string | number;
}

const storage = new AsyncLocalStorage<RequestStore>();

/**
 * Per-request data that follows the request through every async call,
 * so logs and error responses can include the request id without passing
 * it around by hand.
 */
export const RequestContext = {
  run<T>(store: RequestStore, fn: () => T): T {
    return storage.run(store, fn);
  },

  /** The live store object, for code that runs after the async context is gone (e.g. 'finish' events). */
  current(): RequestStore | undefined {
    return storage.getStore();
  },

  get requestId(): string | undefined {
    return storage.getStore()?.requestId;
  },

  get userId(): string | number | undefined {
    return storage.getStore()?.userId;
  },

  /** Called by the auth guard once the caller is known. */
  setUserId(userId: string | number): void {
    const store = storage.getStore();
    if (store) store.userId = userId;
  },
};

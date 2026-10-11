import { Profile, Product, Invoice, Customer, Order } from './types';

export interface DatabaseAPI {
  getProfiles: () => Promise<Profile[]>;
  upsertProfile: (id: string, data: Profile) => Promise<void>;
  deleteProfile: (id: string) => Promise<void>;
  getCatalog: (profileId: string) => Promise<Product[]>;
  upsertCatalogItem: (id: string, profileId: string, data: Product) => Promise<void>;
  deleteCatalogItem: (id: string) => Promise<void>;
  getInvoices: (profileId?: string) => Promise<Invoice[]>;
  upsertInvoice: (id: string, profileId: string, data: Invoice) => Promise<void>;
  deleteInvoice: (id: string) => Promise<void>;
  getCustomers: (profileId?: string) => Promise<Customer[]>;
  upsertCustomer: (id: string, profileId: string, data: Customer) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  getOrders: (profileId?: string) => Promise<Order[]>;
  upsertOrder: (id: string, profileId: string, data: Order) => Promise<void>;
  deleteOrder: (id: string) => Promise<void>;
  getSetting: (key: string) => Promise<any>;
  setSetting: (key: string, value: any) => Promise<void>;
  isReady: () => Promise<boolean>;
  selectCreate: () => Promise<{ success: boolean; filePath?: string; error?: string; canceled?: boolean }>;
  selectOpen: () => Promise<{ success: boolean; filePath?: string; error?: string; canceled?: boolean }>;
}

const getShim = () => ({
  getProfiles: async () => {
    try {
      const val = localStorage.getItem('centragst:profiles');
      return val ? JSON.parse(val) : [];
    } catch {
      return [];
    }
  },

      upsertProfile: async (id: string, data: Profile) => {
        try {
          const val = localStorage.getItem('centragst:profiles');
          const list: Profile[] = val ? JSON.parse(val) : [];
          const idx = list.findIndex(p => p.id === id);
          if (idx !== -1) {
            list[idx] = data;
          } else {
            list.push(data);
          }
          localStorage.setItem('centragst:profiles', JSON.stringify(list));
        } catch (e) {
          console.error('shim: upsertProfile failed', e);
        }
      },

      deleteProfile: async (id: string) => {
        try {
          const val = localStorage.getItem('centragst:profiles');
          if (val) {
            const list: Profile[] = JSON.parse(val);
            const updated = list.filter(p => p.id !== id);
            localStorage.setItem('centragst:profiles', JSON.stringify(updated));
          }
          // Clean up catalog and invoices for this profile
          localStorage.removeItem(`centragst:catalog:${id}`);
          localStorage.removeItem(`centragst:invoices:${id}`);
        } catch (e) {
          console.error('shim: deleteProfile failed', e);
        }
      },

      getCatalog: async (profileId: string) => {
        try {
          const val = localStorage.getItem(`centragst:catalog:${profileId}`);
          return val ? JSON.parse(val) : [];
        } catch {
          return [];
        }
      },

      upsertCatalogItem: async (id: string, profileId: string, data: Product) => {
        try {
          const val = localStorage.getItem(`centragst:catalog:${profileId}`);
          const list: Product[] = val ? JSON.parse(val) : [];
          const idx = list.findIndex(item => item.id === id);
          if (idx !== -1) {
            list[idx] = { ...data, id };
          } else {
            list.push({ ...data, id });
          }
          localStorage.setItem(`centragst:catalog:${profileId}`, JSON.stringify(list));
        } catch (e) {
          console.error('shim: upsertCatalogItem failed', e);
        }
      },

      deleteCatalogItem: async (id: string) => {
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('centragst:catalog:')) {
              const val = localStorage.getItem(key);
              if (val) {
                const list: Product[] = JSON.parse(val);
                if (list.some(item => item.id === id)) {
                  const updated = list.filter(item => item.id !== id);
                  localStorage.setItem(key, JSON.stringify(updated));
                  break;
                }
              }
            }
          }
        } catch (e) {
          console.error('shim: deleteCatalogItem failed', e);
        }
      },

      getInvoices: async (profileId?: string) => {
        try {
          if (profileId && profileId !== 'all') {
            const val = localStorage.getItem(`centragst:invoices:${profileId}`);
            return val ? JSON.parse(val) : [];
          } else {
            // Aggregate all invoices
            const allInvoices: Invoice[] = [];
            for (let i = 0; i < localStorage.length; i++) {
              const key = localStorage.key(i);
              if (key && key.startsWith('centragst:invoices:')) {
                const val = localStorage.getItem(key);
                if (val) {
                  const list: Invoice[] = JSON.parse(val);
                  allInvoices.push(...list);
                }
              }
            }
            return allInvoices.sort((a, b) => b.generatedAt - a.generatedAt);
          }
        } catch {
          return [];
        }
      },

      upsertInvoice: async (id: string, profileId: string, data: Invoice) => {
        try {
          const val = localStorage.getItem(`centragst:invoices:${profileId}`);
          const list: Invoice[] = val ? JSON.parse(val) : [];
          const idx = list.findIndex(inv => inv.id === id);
          if (idx !== -1) {
            list[idx] = data;
          } else {
            list.push(data);
          }
          localStorage.setItem(`centragst:invoices:${profileId}`, JSON.stringify(list));
        } catch (e) {
          console.error('shim: upsertInvoice failed', e);
        }
      },

      deleteInvoice: async (id: string) => {
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('centragst:invoices:')) {
              const val = localStorage.getItem(key);
              if (val) {
                const list: Invoice[] = JSON.parse(val);
                if (list.some(inv => inv.id === id)) {
                  const updated = list.filter(inv => inv.id !== id);
                  localStorage.setItem(key, JSON.stringify(updated));
                  break;
                }
              }
            }
          }
        } catch (e) {
          console.error('shim: deleteInvoice failed', e);
        }
      },

      getCustomers: async (profileId?: string) => {
        try {
          if (profileId && profileId !== 'all') {
            const val = localStorage.getItem(`centragst:customers:${profileId}`);
            return val ? JSON.parse(val) : [];
          } else {
            const allCust: Customer[] = [];
            for (let i = 0; i < localStorage.length; i++) {
              const key = localStorage.key(i);
              if (key && key.startsWith('centragst:customers:')) {
                const val = localStorage.getItem(key);
                if (val) {
                  const list: Customer[] = JSON.parse(val);
                  allCust.push(...list);
                }
              }
            }
            return allCust.sort((a, b) => b.updatedAt - a.updatedAt);
          }
        } catch {
          return [];
        }
      },

      upsertCustomer: async (id: string, profileId: string, data: Customer) => {
        try {
          const val = localStorage.getItem(`centragst:customers:${profileId}`);
          const list: Customer[] = val ? JSON.parse(val) : [];
          const idx = list.findIndex(c => c.id === id);
          if (idx !== -1) {
            list[idx] = data;
          } else {
            list.push(data);
          }
          localStorage.setItem(`centragst:customers:${profileId}`, JSON.stringify(list));
        } catch (e) {
          console.error('shim: upsertCustomer failed', e);
        }
      },

      deleteCustomer: async (id: string) => {
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('centragst:customers:')) {
              const val = localStorage.getItem(key);
              if (val) {
                const list: Customer[] = JSON.parse(val);
                if (list.some(c => c.id === id)) {
                  const updated = list.filter(c => c.id !== id);
                  localStorage.setItem(key, JSON.stringify(updated));
                  break;
                }
              }
            }
          }
        } catch (e) {
          console.error('shim: deleteCustomer failed', e);
        }
      },

      getOrders: async (profileId?: string) => {
        try {
          if (profileId && profileId !== 'all') {
            const val = localStorage.getItem(`centragst:orders:${profileId}`);
            return val ? JSON.parse(val) : [];
          } else {
            const allOrders: Order[] = [];
            for (let i = 0; i < localStorage.length; i++) {
              const key = localStorage.key(i);
              if (key && key.startsWith('centragst:orders:')) {
                const val = localStorage.getItem(key);
                if (val) {
                  const list: Order[] = JSON.parse(val);
                  allOrders.push(...list);
                }
              }
            }
            return allOrders.sort((a, b) => b.createdAt - a.createdAt);
          }
        } catch {
          return [];
        }
      },

      upsertOrder: async (id: string, profileId: string, data: Order) => {
        try {
          const val = localStorage.getItem(`centragst:orders:${profileId}`);
          const list: Order[] = val ? JSON.parse(val) : [];
          const idx = list.findIndex(o => o.id === id);
          if (idx !== -1) {
            list[idx] = data;
          } else {
            list.push(data);
          }
          localStorage.setItem(`centragst:orders:${profileId}`, JSON.stringify(list));
        } catch (e) {
          console.error('shim: upsertOrder failed', e);
        }
      },

      deleteOrder: async (id: string) => {
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('centragst:orders:')) {
              const val = localStorage.getItem(key);
              if (val) {
                const list: Order[] = JSON.parse(val);
                if (list.some(o => o.id === id)) {
                  const updated = list.filter(o => o.id !== id);
                  localStorage.setItem(key, JSON.stringify(updated));
                  break;
                }
              }
            }
          }
        } catch (e) {
          console.error('shim: deleteOrder failed', e);
        }
      },

      getSetting: async (key: string) => {
        try {
          const val = localStorage.getItem(`centragst:${key}`);
          return val ? JSON.parse(val) : null;
        } catch {
          return null;
        }
      },

      setSetting: async (key: string, value: any) => {
        try {
          localStorage.setItem(`centragst:${key}`, JSON.stringify(value));
        } catch (e) {
          console.error('shim: setSetting failed', e);
        }
      },

      isReady: async () => {
        return true;
      },
      selectCreate: async () => {
        return { success: true, filePath: 'mock-test.db' };
      },
  selectOpen: async () => {
    return { success: true, filePath: 'mock-test.db' };
  },
});

const defaultShim = getShim();

export const db: DatabaseAPI = new Proxy({} as DatabaseAPI, {
  get(_target, prop: string) {
    return async (...args: any[]) => {
      const electronDb = typeof window !== 'undefined' && window.electronAPI?.db;
      if (electronDb && typeof (electronDb as any)[prop] === 'function') {
        try {
          return await (electronDb as any)[prop](...args);
        } catch (err: any) {
          // If the IPC handler is not registered in an older running Electron session, fallback gracefully
          if (err && typeof err.message === 'string' && err.message.includes('No handler registered')) {
            console.warn(`IPC handler ${prop} not registered in main process, using fallback store.`, err);
            const shimFn = (defaultShim as any)[prop];
            if (typeof shimFn === 'function') {
              return await shimFn(...args);
            }
          }
          throw err;
        }
      }
      const shimFn = (defaultShim as any)[prop];
      if (typeof shimFn === 'function') {
        return await shimFn(...args);
      }
      return undefined;
    };
  }
});

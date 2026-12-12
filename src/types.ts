export interface Profile {
  id: string;
  name: string;
  bizName: string;
  logo: string; // base64
  gstNo: string;
  address1: string;
  address2: string;
  phone: string;
  tagline: string;
  footerNote: string;
  gstRate: number;
  cgstPct: number;
  sgstPct: number;
  invoicePrefix: string;
  invoiceCounter: number;
  invoiceFormat: 'PREFIX_COUNTER' | 'YEAR_COUNTER';
  bankDetails: string;
  terms: string;
  hsnLabel?: string;
  placeOfSupply?: string;
  enableInvoicing?: boolean;
  enableOrderTracker?: boolean;
}

export interface Product {
  id?: string;
  name: string;
  hsn: string;
  rate: string; // tax-inclusive rate
  category: string;
  gstPct?: number | null;
  unit?: string;
  isRecurring?: boolean;
  defaultBoxQuantity?: number;
  defaultDurationDays?: number;
  defaultReminderLeadDays?: number;
}

export interface LineItem {
  id: string;
  hsn: string;
  description: string;
  qty: number;
  netRate: string | number;
  gstPct: number | null; // null means inherit global GST
  unit?: string;
  isRecurring?: boolean;
  durationDays?: number;
  reminderDays?: number;
}

export interface EyeRx {
  sph?: string; // Sphere
  cyl?: string; // Cylinder
  axis?: string; // Axis
  add?: string; // Near addition
  bc?: string; // Base curve
  dia?: string; // Diameter
}

export interface RxRecord {
  rightEye?: EyeRx; // OD
  leftEye?: EyeRx; // OS
  pupillaryDistance?: string; // PD
  notes?: string;
}

export interface Customer {
  id: string;
  profileId: string;
  name: string;
  mobile: string;
  email?: string;
  address?: string;
  gstNo?: string;
  defaultRx?: RxRecord;
  createdAt: number;
  updatedAt: number;
}

export type OrderType = 'recurring' | 'spectacles' | 'service' | 'general';
export type CycleStatus = 'pending' | 'reminded' | 'reordered' | 'rejected';

export interface RecurringCycle {
  id: string;
  cycleNumber: number; // 1, 2, 3...
  purchaseDate: string; // YYYY-MM-DD
  boxQuantity: number;
  durationDays: number;
  reminderDays: number;
  exhaustionDate: string;
  reminderDueDate: string;
  reminderStage: 1 | 2 | 3 | 4; // 1: Pending, 2: Reminded, 3: Reordered, 4: Rejected
  status: CycleStatus;
  rejectionReason?: string;
  invoiceId?: string;
  invoiceNo?: string;
  completedAt?: number;
}

export interface OrderItem {
  id: string;
  name: string;
  qty: number;
  rate: number;
  type: OrderType;
}

export interface Order {
  id: string;
  profileId: string;
  orderNumber: string;
  invoiceId?: string;
  invoiceNo?: string;
  customerId: string;
  customerName: string;
  mobile: string;
  orderType: OrderType;
  initialOrderDate: string; // YYYY-MM-DD
  items: OrderItem[];
  rx?: RxRecord;
  recurringMaster?: {
    productName: string;
    cycles: RecurringCycle[];
    activeCycleId: string;
  };
  totalAmount: number;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  createdAt: number;
}

export interface CautionThresholdSettings {
  criticalRedDays: number; // default: 3
  cautionYellowDays: number; // default: 7
}

export interface Invoice {
  id: string;
  profileId: string;
  customerName: string;
  mobile: string;
  customerGst: string;
  date: string;
  invoiceNo: string;
  items: LineItem[];
  profileSnapshot: Profile;
  generatedAt: number;
  status: 'draft' | 'generated';
  customerAddress?: string;
  placeOfSupply?: string;
  discount?: number;
  reverseCharge?: 'Yes' | 'No';
  rx?: RxRecord;
}

export interface ElectronAPI {
  isElectron?: boolean;
  saveFile: (
    suggestedName: string,
    contentBase64: string
  ) => Promise<{ success: boolean; canceled?: boolean; filePath?: string; error?: string }>;
  printApp: () => Promise<{ success: boolean; error?: string }>;
  db: {
    getProfiles: () => Promise<any[]>;
    upsertProfile: (id: string, data: any) => Promise<void>;
    deleteProfile: (id: string) => Promise<void>;
    getCatalog: (profileId: string) => Promise<any[]>;
    upsertCatalogItem: (id: string, profileId: string, data: any) => Promise<void>;
    deleteCatalogItem: (id: string) => Promise<void>;
    getInvoices: (profileId?: string) => Promise<any[]>;
    upsertInvoice: (id: string, profileId: string, data: any) => Promise<void>;
    deleteInvoice: (id: string) => Promise<void>;
    getCustomers: (profileId?: string) => Promise<any[]>;
    upsertCustomer: (id: string, profileId: string, data: any) => Promise<void>;
    deleteCustomer: (id: string) => Promise<void>;
    getOrders: (profileId?: string) => Promise<any[]>;
    upsertOrder: (id: string, profileId: string, data: any) => Promise<void>;
    deleteOrder: (id: string) => Promise<void>;
    getSetting: (key: string) => Promise<any>;
    setSetting: (key: string, value: any) => Promise<void>;
    isReady: () => Promise<boolean>;
    selectCreate: () => Promise<{ success: boolean; filePath?: string; error?: string; canceled?: boolean }>;
    selectOpen: () => Promise<{ success: boolean; filePath?: string; error?: string; canceled?: boolean }>;
  };
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

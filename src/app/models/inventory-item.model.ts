export interface InventoryItem {
  id: string;
  barcode: string;
  name: string;
  price: number;
  quantity: number;
  /** Optional emoji shown on product tiles in the Sell screen. */
  emoji?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CartItem {
  item: InventoryItem;
  quantity: number;
}

export type PaymentMethod = 'cash' | 'upi' | 'wallet';

export interface Sale {
  id: string;
  items: CartItem[];
  total: number;
  timestamp: Date;
  paymentMethod?: PaymentMethod;
  /** Cash handed over by the customer (cash sales only). */
  tendered?: number;
  /** Change given back (cash sales only). */
  change?: number;
}

/** Top-level screens of the app. */
export enum AppMode {
  INVENTORY = 'inventory',
  SALES = 'sales',
  REPORTS = 'reports',
  WALLET = 'wallet',
  REWARDS = 'rewards',
  PAY = 'pay',
  SETTINGS = 'settings'
}

/** Stock level at or below which an item is flagged as "low". */
export const LOW_STOCK_THRESHOLD = 5;

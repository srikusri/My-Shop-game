import { Injectable } from '@angular/core';
import { InventoryItem, Sale } from '../models/inventory-item.model';
import { safeParse } from '../shared/safe-json';

@Injectable({
  providedIn: 'root'
})
export class StorageService {
  private readonly INVENTORY_KEY = 'inventory_items';
  private readonly SALES_KEY = 'sales_history';

  // Generic storage operations. localStorage can throw (private mode, quota),
  // so every access is guarded: the game keeps working, it just won't persist.
  getItem(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  setItem(key: string, value: string): boolean {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (error) {
      console.warn(`Could not save "${key}"`, error);
      return false;
    }
  }

  removeItem(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }

  getJson<T>(key: string, fallback: T): T {
    return safeParse<T>(this.getItem(key), fallback);
  }

  setJson(key: string, value: unknown): boolean {
    return this.setItem(key, JSON.stringify(value));
  }

  // Inventory operations
  getInventory(): InventoryItem[] {
    const items = this.getJson<any[]>(this.INVENTORY_KEY, []);
    if (!Array.isArray(items)) return [];
    return items
      .filter(i => i && typeof i.barcode === 'string')
      .map(i => ({
        ...i,
        price: Number(i.price) || 0,
        quantity: Math.max(0, Math.floor(Number(i.quantity) || 0)),
        createdAt: new Date(i.createdAt),
        updatedAt: new Date(i.updatedAt)
      }));
  }

  saveInventory(items: InventoryItem[]): void {
    this.setJson(this.INVENTORY_KEY, items);
  }

  // Sales operations (legacy key, kept for the data-reset helpers)
  getSales(): Sale[] {
    return this.getJson<Sale[]>(this.SALES_KEY, []);
  }

  saveSale(sale: Sale): void {
    const sales = this.getSales();
    sales.push(sale);
    this.setJson(this.SALES_KEY, sales);
  }

  clearInventory(): void {
    this.removeItem(this.INVENTORY_KEY);
  }

  clearSales(): void {
    this.removeItem(this.SALES_KEY);
  }
}

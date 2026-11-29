import { Injectable, signal, computed } from '@angular/core';
import { StorageService } from './storage.service';
import { InventoryItem, LOW_STOCK_THRESHOLD } from '../models/inventory-item.model';
import { newId } from '../shared/safe-json';
import { roundMoney } from '../shared/money';
import { generateStoreBarcode } from '../shared/barcode';

@Injectable({
  providedIn: 'root'
})
export class InventoryService {
  private inventorySignal = signal<InventoryItem[]>([]);

  inventory = this.inventorySignal.asReadonly();
  inventoryCount = computed(() => this.inventorySignal().length);
  /** Total number of units on the shelves. */
  totalUnits = computed(() => this.inventorySignal().reduce((sum, i) => sum + i.quantity, 0));
  /** What the current stock would sell for. */
  stockValue = computed(() =>
    roundMoney(this.inventorySignal().reduce((sum, i) => sum + i.price * i.quantity, 0))
  );
  lowStockItems = computed(() =>
    this.inventorySignal().filter(i => i.quantity > 0 && i.quantity <= LOW_STOCK_THRESHOLD)
  );
  outOfStockItems = computed(() => this.inventorySignal().filter(i => i.quantity === 0));

  constructor(private storageService: StorageService) {
    this.loadInventory();
  }

  private loadInventory(): void {
    this.inventorySignal.set(this.storageService.getInventory());
  }

  private commit(items: InventoryItem[]): void {
    this.inventorySignal.set(items);
    this.storageService.saveInventory(items);
  }

  getItemByBarcode(barcode: string): InventoryItem | undefined {
    const code = barcode.trim();
    return this.inventorySignal().find(item => item.barcode === code);
  }

  /** A fresh, unused EAN-13 code for products that do not have a barcode. */
  generateBarcode(): string {
    return generateStoreBarcode(code => !!this.getItemByBarcode(code));
  }

  addItem(barcode: string, name: string, price: number, quantity: number, emoji?: string): InventoryItem {
    const code = barcode.trim();
    const existingItem = this.getItemByBarcode(code);

    if (existingItem) {
      return this.updateItem(existingItem.id, { name, price, quantity, emoji });
    }

    const now = new Date();
    const newItem: InventoryItem = {
      id: newId(),
      barcode: code,
      name: name.trim(),
      price: roundMoney(price),
      quantity: Math.max(0, Math.floor(quantity)),
      emoji,
      createdAt: now,
      updatedAt: now
    };

    this.commit([...this.inventorySignal(), newItem]);
    return newItem;
  }

  updateItem(id: string, updates: Partial<Omit<InventoryItem, 'id' | 'barcode' | 'createdAt'>>): InventoryItem {
    const cleaned = { ...updates };
    if (cleaned.name !== undefined) cleaned.name = cleaned.name.trim();
    if (cleaned.price !== undefined) cleaned.price = roundMoney(cleaned.price);
    if (cleaned.quantity !== undefined) cleaned.quantity = Math.max(0, Math.floor(cleaned.quantity));

    const updatedInventory = this.inventorySignal().map(item =>
      item.id === id ? { ...item, ...cleaned, updatedAt: new Date() } : item
    );

    this.commit(updatedInventory);
    return updatedInventory.find(item => item.id === id)!;
  }

  /** Add units to (or, with a negative number, remove from) an item's stock. */
  adjustQuantity(id: string, delta: number): void {
    const item = this.inventorySignal().find(i => i.id === id);
    if (item) {
      this.updateItem(id, { quantity: item.quantity + delta });
    }
  }

  decreaseQuantity(barcode: string, quantity: number): boolean {
    const item = this.getItemByBarcode(barcode);

    if (!item || quantity <= 0 || item.quantity < quantity) {
      return false;
    }

    this.updateItem(item.id, { quantity: item.quantity - quantity });
    return true;
  }

  /** Remove every product from the shelves. */
  clearAll(): void {
    this.commit([]);
  }

  deleteItem(id: string): void {
    this.commit(this.inventorySignal().filter(item => item.id !== id));
  }
}

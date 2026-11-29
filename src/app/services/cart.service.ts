import { Injectable, signal, computed } from '@angular/core';
import { CartItem, InventoryItem, PaymentMethod, Sale } from '../models/inventory-item.model';
import { StorageService } from './storage.service';
import { InventoryService } from './inventory.service';
import { SalesHistoryService } from './sales-history.service';
import { roundMoney } from '../shared/money';
import { newId } from '../shared/safe-json';

export type AddToCartResult = 'ok' | 'invalid' | 'out_of_stock' | 'not_enough';

export interface PaymentDetails {
  method: PaymentMethod;
  /** Cash handed over (cash sales). */
  tendered?: number;
}

interface CartLine {
  barcode: string;
  quantity: number;
}

const CART_KEY = 'kids_cart';

@Injectable({
  providedIn: 'root'
})
export class CartService {
  private lines = signal<CartLine[]>([]);

  /**
   * The cart, always resolved against the *current* inventory so prices and
   * stock levels can never go stale. Items that were deleted or sold out are
   * dropped and quantities are capped to what is actually on the shelf.
   */
  cart = computed<CartItem[]>(() => {
    const result: CartItem[] = [];
    for (const line of this.lines()) {
      const item = this.inventoryService.getItemByBarcode(line.barcode);
      if (!item || item.quantity <= 0) continue;
      result.push({ item, quantity: Math.min(line.quantity, item.quantity) });
    }
    return result;
  });

  cartCount = computed(() => this.cart().reduce((sum, c) => sum + c.quantity, 0));
  cartTotal = computed(() =>
    roundMoney(this.cart().reduce((sum, c) => sum + c.item.price * c.quantity, 0))
  );

  constructor(
    private storageService: StorageService,
    private inventoryService: InventoryService,
    private salesHistoryService: SalesHistoryService
  ) {
    this.loadCart();
  }

  private loadCart(): void {
    const saved = this.storageService.getJson<CartLine[]>(CART_KEY, []);
    if (Array.isArray(saved)) {
      this.lines.set(
        saved.filter(l => l && typeof l.barcode === 'string' && Number.isInteger(l.quantity) && l.quantity > 0)
      );
    }
  }

  private setLines(lines: CartLine[]): void {
    this.lines.set(lines);
    this.storageService.setJson(CART_KEY, lines);
  }

  quantityInCart(barcode: string): number {
    return this.cart().find(c => c.item.barcode === barcode)?.quantity ?? 0;
  }

  addToCart(item: InventoryItem, quantity: number = 1): AddToCartResult {
    if (!Number.isInteger(quantity) || quantity < 1) {
      return 'invalid';
    }

    // Always check the live stock, not the (possibly stale) object passed in
    const live = this.inventoryService.getItemByBarcode(item.barcode);
    if (!live || live.quantity <= 0) {
      return 'out_of_stock';
    }

    const inCart = this.quantityInCart(live.barcode);
    if (inCart + quantity > live.quantity) {
      return 'not_enough';
    }

    const lines = this.lines();
    const existing = lines.find(l => l.barcode === live.barcode);
    this.setLines(
      existing
        ? lines.map(l => (l.barcode === live.barcode ? { ...l, quantity: inCart + quantity } : l))
        : [...lines, { barcode: live.barcode, quantity }]
    );
    return 'ok';
  }

  updateCartItemQuantity(barcode: string, quantity: number): boolean {
    if (!Number.isInteger(quantity) || quantity < 0) {
      return false;
    }
    if (quantity === 0) {
      this.removeFromCart(barcode);
      return true;
    }

    const item = this.inventoryService.getItemByBarcode(barcode);
    if (!item || quantity > item.quantity) {
      return false;
    }

    this.setLines(this.lines().map(l => (l.barcode === barcode ? { ...l, quantity } : l)));
    return true;
  }

  removeFromCart(barcode: string): void {
    this.setLines(this.lines().filter(l => l.barcode !== barcode));
  }

  clearCart(): void {
    this.setLines([]);
  }

  /**
   * Turn the cart into a sale. All-or-nothing: if any line can no longer be
   * fulfilled nothing is deducted from the inventory.
   */
  finalizeSale(payment?: PaymentDetails): Sale | null {
    const cartItems = this.cart();
    if (cartItems.length === 0) {
      return null;
    }

    // Verify everything first so a failure cannot leave a half-processed sale
    for (const { item, quantity } of cartItems) {
      const live = this.inventoryService.getItemByBarcode(item.barcode);
      if (!live || live.quantity < quantity) {
        return null;
      }
    }

    // Snapshot the lines (price at the time of sale) before touching stock
    const items: CartItem[] = cartItems.map(c => ({ item: { ...c.item }, quantity: c.quantity }));
    const total = this.cartTotal();

    for (const { item, quantity } of items) {
      this.inventoryService.decreaseQuantity(item.barcode, quantity);
    }

    const sale: Sale = {
      id: newId(),
      items,
      total,
      timestamp: new Date()
    };

    if (payment) {
      sale.paymentMethod = payment.method;
      if (payment.method === 'cash' && payment.tendered !== undefined) {
        sale.tendered = roundMoney(payment.tendered);
        sale.change = roundMoney(Math.max(0, payment.tendered - total));
      }
    }

    this.salesHistoryService.addSale(sale);
    this.clearCart();
    return sale;
  }
}

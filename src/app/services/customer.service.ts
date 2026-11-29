import { Injectable, signal, computed } from '@angular/core';
import { Customer, Order, CUSTOMER_NAMES, CUSTOMER_AVATARS } from '../models/customer.model';
import { OrderItem } from '../models/game.model';
import { InventoryService } from './inventory.service';
import { GameService } from './game.service';
import { SoundService } from './sound.service';
import { ToastService } from './toast.service';
import { StorageService } from './storage.service';
import { CartItem, Sale } from '../models/inventory-item.model';
import { newId } from '../shared/safe-json';

const ENABLED_KEY = 'kids_customers_enabled';
const MAX_QUEUE_SIZE = 3;
const SPAWN_INTERVAL_MS = 12000;
const FIRST_CUSTOMER_DELAY_MS = 3000;
const PATIENCE_SECONDS = 45;

export interface OrderLineStatus {
  line: OrderItem;
  inCart: number;
  ready: boolean;
}

export interface ServedCustomer {
  customer: Customer;
  coins: number;
}

/**
 * The "customer rush" mini-game. Customers queue up with an order; the player
 * serves them by ringing up a sale that contains everything they asked for.
 * The queue only runs while the Sell screen is open.
 */
@Injectable({
  providedIn: 'root'
})
export class CustomerService {
  private customersSignal = signal<Customer[]>([]);
  customers = this.customersSignal.asReadonly();
  waitingCount = computed(() => this.customersSignal().filter(c => c.status === 'waiting').length);

  private enabledSignal = signal(true);
  /** Player can switch the rush off in Settings. */
  enabled = this.enabledSignal.asReadonly();

  private watchers = 0;
  private spawnTimer: ReturnType<typeof setInterval> | null = null;
  private patienceTimer: ReturnType<typeof setInterval> | null = null;
  private firstSpawnTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private inventoryService: InventoryService,
    private gameService: GameService,
    private soundService: SoundService,
    private toastService: ToastService,
    private storage: StorageService
  ) {
    this.enabledSignal.set(this.storage.getItem(ENABLED_KEY) !== 'false');
  }

  // ---------------------------------------------------------------------------
  // Lifecycle - timers only run while at least one view is watching the queue
  // ---------------------------------------------------------------------------

  start(): void {
    this.watchers++;
    if (this.watchers === 1) {
      this.startTimers();
    }
  }

  stop(): void {
    this.watchers = Math.max(0, this.watchers - 1);
    if (this.watchers === 0) {
      this.stopTimers();
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabledSignal.set(enabled);
    this.storage.setItem(ENABLED_KEY, String(enabled));
    if (!enabled) {
      this.customersSignal.set([]);
    } else if (this.watchers > 0) {
      this.scheduleFirstCustomer();
    }
  }

  private startTimers(): void {
    this.stopTimers();
    this.spawnTimer = setInterval(() => this.trySpawn(), SPAWN_INTERVAL_MS);
    this.patienceTimer = setInterval(() => this.tickPatience(), 1000);
    this.scheduleFirstCustomer();
  }

  private stopTimers(): void {
    if (this.spawnTimer) clearInterval(this.spawnTimer);
    if (this.patienceTimer) clearInterval(this.patienceTimer);
    if (this.firstSpawnTimer) clearTimeout(this.firstSpawnTimer);
    this.spawnTimer = this.patienceTimer = this.firstSpawnTimer = null;
  }

  private scheduleFirstCustomer(): void {
    if (this.firstSpawnTimer) clearTimeout(this.firstSpawnTimer);
    this.firstSpawnTimer = setTimeout(() => this.trySpawn(), FIRST_CUSTOMER_DELAY_MS);
  }

  // ---------------------------------------------------------------------------
  // Spawning
  // ---------------------------------------------------------------------------

  private trySpawn(): void {
    if (!this.enabledSignal() || this.customersSignal().length >= MAX_QUEUE_SIZE) return;

    const order = this.generateOrder();
    if (!order) return; // nothing in stock to order

    const customer: Customer = {
      id: newId(),
      name: this.random(CUSTOMER_NAMES),
      avatar: this.random(CUSTOMER_AVATARS),
      order,
      patience: 100,
      maxPatience: PATIENCE_SECONDS,
      joinedAt: new Date(),
      status: 'waiting'
    };

    this.customersSignal.update(current => [...current, customer]);
    this.soundService.playSound('click');
  }

  /** Builds an order from items that are really in stock (never more than the shelf holds). */
  private generateOrder(): Order | null {
    const inStock = this.inventoryService.inventory().filter(i => i.quantity > 0);
    if (inStock.length === 0) return null;

    // Don't order what other waiting customers already need, if we can avoid it
    const numItems = Math.min(inStock.length, Math.floor(Math.random() * 3) + 1);
    const pool = [...inStock];
    const items: OrderItem[] = [];
    let total = 0;

    for (let i = 0; i < numItems; i++) {
      const item = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      const quantity = Math.min(item.quantity, Math.floor(Math.random() * 2) + 1);
      items.push({
        barcode: item.barcode,
        name: item.name,
        quantity,
        price: item.price,
        emoji: item.emoji
      });
      total += item.price * quantity;
    }

    return {
      id: newId(),
      items,
      total,
      reward: Math.floor(total * 0.1) + 10 // coins: 10% of the bill + 10 bonus
    };
  }

  // ---------------------------------------------------------------------------
  // Patience
  // ---------------------------------------------------------------------------

  private tickPatience(): void {
    const current = this.customersSignal();
    if (!current.some(c => c.status === 'waiting')) return;

    const step = 100 / PATIENCE_SECONDS;
    const leavers: Customer[] = [];
    const next: Customer[] = [];

    for (const c of current) {
      const patience = c.patience - step;
      if (patience <= 0) {
        leavers.push(c);
      } else {
        next.push({ ...c, patience });
      }
    }

    this.customersSignal.set(next);

    // Side effects happen outside of the signal update
    if (leavers.length > 0) {
      this.soundService.playErrorSound();
      this.toastService.warn(
        'Customer left',
        `${leavers.map(l => l.name).join(', ')} got tired of waiting.`
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Serving
  // ---------------------------------------------------------------------------

  /** How much of each order line is currently in the cart. */
  orderStatus(customer: Customer, cart: CartItem[]): OrderLineStatus[] {
    return customer.order.items.map(line => {
      const inCart = cart.find(c => c.item.barcode === line.barcode)?.quantity ?? 0;
      return { line, inCart, ready: inCart >= line.quantity };
    });
  }

  isReady(customer: Customer, cart: CartItem[]): boolean {
    return this.orderStatus(customer, cart).every(s => s.ready);
  }

  /**
   * Called after a sale is completed: every waiting customer whose order is
   * fully covered by the sale is served (most impatient first). Each unit in
   * the sale can only satisfy one customer.
   */
  serveFromSale(sale: Sale): ServedCustomer[] {
    const available = new Map<string, number>();
    for (const { item, quantity } of sale.items) {
      available.set(item.barcode, (available.get(item.barcode) ?? 0) + quantity);
    }

    const waiting = this.customersSignal()
      .filter(c => c.status === 'waiting')
      .sort((a, b) => a.patience - b.patience);

    const served: ServedCustomer[] = [];
    for (const customer of waiting) {
      const covered = customer.order.items.every(l => (available.get(l.barcode) ?? 0) >= l.quantity);
      if (!covered) continue;

      customer.order.items.forEach(l => available.set(l.barcode, (available.get(l.barcode) ?? 0) - l.quantity));

      // Serving quickly earns up to 50% extra
      const speedBonus = Math.round(customer.order.reward * 0.5 * (customer.patience / 100));
      const coins = customer.order.reward + speedBonus;
      served.push({ customer, coins });
    }

    if (served.length > 0) {
      const servedIds = new Set(served.map(s => s.customer.id));
      this.customersSignal.update(list => list.filter(c => !servedIds.has(c.id)));

      const totalCoins = served.reduce((sum, s) => sum + s.coins, 0);
      this.gameService.addCoins(totalCoins);
      this.gameService.addExperience(20 * served.length);
      this.soundService.playSuccessJingle();
      this.toastService.success(
        served.length === 1 ? `${served[0].customer.name} is happy!` : `${served.length} customers served!`,
        `Bonus +${totalCoins} coins for filling ${served.length === 1 ? 'their order' : 'their orders'}.`
      );
    }

    return served;
  }

  dismissCustomer(customerId: string): void {
    this.customersSignal.update(current => current.filter(c => c.id !== customerId));
  }

  private random<T>(list: readonly T[]): T {
    return list[Math.floor(Math.random() * list.length)];
  }
}

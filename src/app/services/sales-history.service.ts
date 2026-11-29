import { Injectable, signal, computed } from '@angular/core';
import { Sale } from '../models/inventory-item.model';
import { StorageService } from './storage.service';
import { roundMoney } from '../shared/money';

const MAX_SALES_KEPT = 500;

@Injectable({
  providedIn: 'root'
})
export class SalesHistoryService {
  private readonly STORAGE_KEY = 'kids_sales_history';
  private salesHistorySignal = signal<Sale[]>([]);

  salesHistory = this.salesHistorySignal.asReadonly();

  totalSales = computed(() =>
    roundMoney(this.salesHistorySignal().reduce((sum, sale) => sum + sale.total, 0))
  );
  totalTransactions = computed(() => this.salesHistorySignal().length);

  constructor(private storageService: StorageService) {
    this.loadSalesHistory();
  }

  private loadSalesHistory(): void {
    const sales = this.storageService.getJson<any[]>(this.STORAGE_KEY, []);
    if (!Array.isArray(sales)) return;

    // Convert timestamp strings back to Date objects
    this.salesHistorySignal.set(
      sales
        .filter(sale => sale && Array.isArray(sale.items))
        .map(sale => ({
          ...sale,
          timestamp: new Date(sale.timestamp),
          items: sale.items.map((line: any) => ({
            ...line,
            item: {
              ...line.item,
              createdAt: new Date(line.item?.createdAt),
              updatedAt: new Date(line.item?.updatedAt)
            }
          }))
        }))
    );
  }

  private saveSalesHistory(): void {
    this.storageService.setJson(this.STORAGE_KEY, this.salesHistorySignal());
  }

  addSale(sale: Sale): void {
    // Newest first; keep the list bounded so localStorage never overflows
    const updatedHistory = [sale, ...this.salesHistorySignal()].slice(0, MAX_SALES_KEPT);
    this.salesHistorySignal.set(updatedHistory);
    this.saveSalesHistory();
  }

  getTotalSales(): number {
    return this.totalSales();
  }

  getTotalTransactions(): number {
    return this.totalTransactions();
  }

  getSalesToday(): Sale[] {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return this.salesHistory().filter(sale => new Date(sale.timestamp) >= start);
  }

  getSalesThisWeek(): Sale[] {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    return this.salesHistory().filter(sale => new Date(sale.timestamp) >= weekAgo);
  }

  getSalesThisMonth(): Sale[] {
    const today = new Date();
    const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    return this.salesHistory().filter(sale => new Date(sale.timestamp) >= firstDayOfMonth);
  }

  clearHistory(): void {
    this.salesHistorySignal.set([]);
    this.storageService.removeItem(this.STORAGE_KEY);
  }

  deleteSale(saleId: string): void {
    this.salesHistorySignal.set(this.salesHistory().filter(sale => sale.id !== saleId));
    this.saveSalesHistory();
  }
}

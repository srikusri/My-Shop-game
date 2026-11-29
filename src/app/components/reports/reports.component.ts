import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { SalesHistoryService } from '../../services/sales-history.service';
import { ConfirmService } from '../../services/confirm.service';
import { ToastService } from '../../services/toast.service';
import { CurrencyFormatPipe } from '../../pipes/currency-format.pipe';
import { Sale } from '../../models/inventory-item.model';
import { IconComponent } from '../../shared/icon.component';
import { roundMoney } from '../../shared/money';

type Range = 'today' | 'week' | 'month' | 'all';

const DAY = 24 * 60 * 60 * 1000;

@Component({
  selector: 'app-reports',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyFormatPipe, IconComponent],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Reports</h1>
          <p class="page-subtitle">How your shop is doing.</p>
        </div>
        <div class="segmented" role="tablist" aria-label="Time range">
          @for (r of ranges; track r.id) {
            <button role="tab" [attr.aria-selected]="range() === r.id" [class.active]="range() === r.id" (click)="range.set(r.id)">{{ r.label }}</button>
          }
        </div>
      </div>

      <div class="grid-4 stats">
        <div class="stat-tile success"><span class="stat-icon"><app-icon name="coins" /></span>
          <div><div class="stat-label">Revenue</div><div class="stat-value">{{ stats().revenue | currencyFormat }}</div></div></div>
        <div class="stat-tile"><span class="stat-icon"><app-icon name="receipt" /></span>
          <div><div class="stat-label">Sales</div><div class="stat-value">{{ sales().length }}</div></div></div>
        <div class="stat-tile"><span class="stat-icon"><app-icon name="trend" /></span>
          <div><div class="stat-label">Average sale</div><div class="stat-value">{{ stats().average | currencyFormat }}</div></div></div>
        <div class="stat-tile"><span class="stat-icon"><app-icon name="package" /></span>
          <div><div class="stat-label">Items sold</div><div class="stat-value">{{ stats().units }}</div></div></div>
      </div>

      @if (sales().length === 0) {
        <div class="card empty-state">
          <span class="empty-icon"><app-icon name="chart" [size]="30" /></span>
          <h3>No sales {{ range() === 'all' ? 'yet' : 'in this period' }}</h3>
          <p>Completed sales will appear here with your best sellers.</p>
        </div>
      } @else {
        <div class="cols">
          <section class="card">
            <div class="card-header"><h2 class="card-title">Best sellers</h2></div>
            <ul class="top">
              @for (p of top(); track p.name; let i = $index) {
                <li>
                  <span class="rank">{{ i + 1 }}</span>
                  <div class="t-main">
                    <div class="t-row"><strong class="truncate">{{ p.emoji || '📦' }} {{ p.name }}</strong><span class="num">{{ p.units }} sold</span></div>
                    <div class="progress"><span [style.width.%]="p.units / top()[0].units * 100"></span></div>
                  </div>
                  <span class="num rev">{{ p.revenue | currencyFormat }}</span>
                </li>
              }
            </ul>
          </section>

          <section class="card">
            <div class="card-header">
              <h2 class="card-title">Sales log</h2>
              <button class="btn btn-ghost btn-sm" (click)="clearAll()">Clear history</button>
            </div>
            <ul class="log">
              @for (s of sales(); track s.id) {
                <li>
                  <button class="log-row" (click)="toggle(s.id)" [attr.aria-expanded]="open() === s.id">
                    <span class="l-icon"><app-icon [name]="s.paymentMethod === 'cash' ? 'cash' : s.paymentMethod === 'upi' ? 'qr' : 'receipt'" [size]="18" /></span>
                    <span class="l-main">
                      <strong class="num">{{ s.total | currencyFormat }}</strong>
                      <span class="text-muted small">{{ s.timestamp.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) }} · {{ count(s) }} items</span>
                    </span>
                    @if (s.paymentMethod) { <span class="badge badge-neutral">{{ s.paymentMethod === 'cash' ? 'Cash' : 'QR' }}</span> }
                    <app-icon [name]="open() === s.id ? 'chevron-down' : 'chevron-right'" [size]="16" />
                  </button>
                  @if (open() === s.id) {
                    <div class="detail">
                      @for (l of s.items; track l.item.barcode) {
                        <div class="d-line"><span>{{ l.quantity }} × {{ l.item.name }}</span><span class="num">{{ l.item.price * l.quantity | currencyFormat }}</span></div>
                      }
                      <button class="btn btn-danger-soft btn-sm" (click)="remove(s)"><app-icon name="trash" [size]="15" /> Delete record</button>
                    </div>
                  }
                </li>
              }
            </ul>
          </section>
        </div>
      }
    </div>
  `,
  styles: [`
    .stats { margin-bottom: 1rem; }
    .cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1rem; align-items: start; }
    @media (max-width: 900px) { .cols { grid-template-columns: 1fr; } }
    .top, .log { list-style: none; }
    .top li { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; align-items: center; gap: 0.75rem; padding: 0.75rem 1.25rem; border-bottom: 1px solid var(--border); }
    .top li:last-child, .log li:last-child { border-bottom: 0; }
    .rank { width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; background: var(--brand-soft); color: var(--brand-strong); font-size: 0.8125rem; font-weight: 700; }
    .t-main { display: flex; flex-direction: column; gap: 0.375rem; min-width: 0; }
    .t-row { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.9375rem; }
    .t-row span { color: var(--text-3); font-size: 0.8125rem; white-space: nowrap; }
    .rev { font-weight: 650; }
    .progress { height: 6px; }
    .log li { border-bottom: 1px solid var(--border); }
    .log-row { width: 100%; display: flex; align-items: center; gap: 0.75rem; padding: 0.75rem 1.25rem; border: 0; background: transparent; font-family: inherit; color: var(--text-3); text-align: left; cursor: pointer; }
    .log-row:hover { background: var(--surface-2); }
    .l-icon { width: 36px; height: 36px; display: grid; place-items: center; border-radius: 10px; background: var(--brand-soft); color: var(--brand); }
    .l-main { flex: 1; display: flex; flex-direction: column; line-height: 1.3; color: var(--text); min-width: 0; }
    .small { font-size: 0.8125rem; }
    .detail { display: flex; flex-direction: column; gap: 0.375rem; padding: 0 1.25rem 1rem 4.25rem; font-size: 0.875rem; color: var(--text-2); }
    .d-line { display: flex; justify-content: space-between; gap: 1rem; }
    .detail .btn { align-self: flex-start; margin-top: 0.375rem; }
  `]
})
export class ReportsComponent {
  protected readonly ranges: { id: Range; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'week', label: '7 days' },
    { id: 'month', label: '30 days' },
    { id: 'all', label: 'All' }
  ];

  range = signal<Range>('today');
  open = signal<string | null>(null);

  sales = computed<Sale[]>(() => {
    const all = this.history.salesHistory();
    const now = Date.now();
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const from =
      this.range() === 'today' ? start.getTime()
      : this.range() === 'week' ? now - 7 * DAY
      : this.range() === 'month' ? now - 30 * DAY
      : 0;
    return all.filter(s => new Date(s.timestamp).getTime() >= from);
  });

  stats = computed(() => {
    const list = this.sales();
    const revenue = roundMoney(list.reduce((sum, s) => sum + s.total, 0));
    const units = list.reduce((sum, s) => sum + this.count(s), 0);
    return { revenue, units, average: list.length ? roundMoney(revenue / list.length) : 0 };
  });

  top = computed(() => {
    const map = new Map<string, { name: string; emoji?: string; units: number; revenue: number }>();
    for (const s of this.sales()) {
      for (const l of s.items) {
        const key = l.item.barcode;
        const row = map.get(key) ?? { name: l.item.name, emoji: l.item.emoji, units: 0, revenue: 0 };
        row.units += l.quantity;
        row.revenue = roundMoney(row.revenue + l.item.price * l.quantity);
        map.set(key, row);
      }
    }
    return [...map.values()].sort((a, b) => b.units - a.units).slice(0, 5);
  });

  constructor(
    private history: SalesHistoryService,
    private confirm: ConfirmService,
    private toast: ToastService
  ) {}

  count(s: Sale): number {
    return s.items.reduce((n, l) => n + l.quantity, 0);
  }

  toggle(id: string): void {
    this.open.update(cur => (cur === id ? null : id));
  }

  async remove(s: Sale): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Delete this sale record?',
      message: 'Stock is not put back on the shelves and the wallet is not changed.',
      confirmText: 'Delete',
      tone: 'danger'
    });
    if (ok) {
      this.history.deleteSale(s.id);
      this.toast.info('Record deleted');
    }
  }

  async clearAll(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Clear all sales history?',
      message: 'This removes every sale record on this device and cannot be undone.',
      confirmText: 'Clear history',
      tone: 'danger'
    });
    if (ok) {
      this.history.clearHistory();
      this.toast.info('Sales history cleared');
    }
  }
}

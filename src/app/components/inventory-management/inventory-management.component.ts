import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InventoryService } from '../../services/inventory.service';
import { GameService } from '../../services/game.service';
import { SoundService } from '../../services/sound.service';
import { ToastService } from '../../services/toast.service';
import { ConfirmService } from '../../services/confirm.service';
import { CurrencyService } from '../../services/currency.service';
import { CurrencyFormatPipe } from '../../pipes/currency-format.pipe';
import { InventoryItem, LOW_STOCK_THRESHOLD } from '../../models/inventory-item.model';
import { IconComponent } from '../../shared/icon.component';
import { ScannerComponent } from '../../shared/scanner.component';

type Filter = 'all' | 'low' | 'out';

const EMOJIS = [
  '🍎', '🍌', '🥕', '🥛', '🍞', '🧀', '🥚', '🍪', '🍫', '🍬', '🥤', '🧃',
  '🍕', '🍦', '✏️', '📒', '🧸', '⚽', '🎨', '🧴', '🪥', '🔋'
];

interface FormState {
  id: string | null;
  barcode: string;
  name: string;
  price: string;
  quantity: string;
  emoji: string;
}

const emptyForm = (): FormState => ({ id: null, barcode: '', name: '', price: '', quantity: '1', emoji: '' });

@Component({
  selector: 'app-inventory-management',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, CurrencyFormatPipe, IconComponent, ScannerComponent],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Stock</h1>
          <p class="page-subtitle">Everything on your shelves, and what it's worth.</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-primary" (click)="openAdd()"><app-icon name="plus" [size]="18" /> Add item</button>
        </div>
      </div>

      <div class="grid-4 stats">
        <div class="stat-tile"><span class="stat-icon"><app-icon name="tag" /></span>
          <div><div class="stat-label">Products</div><div class="stat-value">{{ inventory.inventoryCount() }}</div></div></div>
        <div class="stat-tile"><span class="stat-icon"><app-icon name="layers" /></span>
          <div><div class="stat-label">Units</div><div class="stat-value">{{ inventory.totalUnits() }}</div></div></div>
        <div class="stat-tile success"><span class="stat-icon"><app-icon name="coins" /></span>
          <div><div class="stat-label">Stock value</div><div class="stat-value">{{ inventory.stockValue() | currencyFormat }}</div></div></div>
        <div class="stat-tile" [class.warn]="attention() > 0"><span class="stat-icon"><app-icon name="alert" /></span>
          <div><div class="stat-label">Need restock</div><div class="stat-value">{{ attention() }}</div></div></div>
      </div>

      <div class="card list-card">
        <div class="toolbar">
          <div class="input-group grow">
            <span class="input-icon"><app-icon name="search" [size]="18" /></span>
            <input class="input" type="search" placeholder="Search name or barcode" [ngModel]="query()" (ngModelChange)="query.set($event)" aria-label="Search stock" />
          </div>
          <div class="row-wrap">
            <button class="chip" [class.active]="filter() === 'all'" (click)="filter.set('all')">All</button>
            <button class="chip" [class.active]="filter() === 'low'" (click)="filter.set('low')">Low ({{ inventory.lowStockItems().length }})</button>
            <button class="chip" [class.active]="filter() === 'out'" (click)="filter.set('out')">Out ({{ inventory.outOfStockItems().length }})</button>
          </div>
        </div>

        @if (inventory.inventoryCount() === 0) {
          <div class="empty-state">
            <span class="empty-icon"><app-icon name="package" [size]="30" /></span>
            <h3>Your shelves are empty</h3>
            <p>Add your first product by scanning its barcode or typing it in.</p>
            <button class="btn btn-primary" (click)="openAdd()"><app-icon name="plus" [size]="18" /> Add first item</button>
          </div>
        } @else if (visible().length === 0) {
          <div class="empty-state">
            <h3>No matching items</h3>
            <p>Try a different search or filter.</p>
          </div>
        } @else {
          <ul class="items">
            @for (item of visible(); track item.id) {
              <li class="item">
                <span class="emoji" aria-hidden="true">{{ item.emoji || '📦' }}</span>
                <div class="info">
                  <strong class="truncate">{{ item.name }}</strong>
                  <span class="code"><app-icon name="barcode" [size]="12" /> {{ item.barcode }}</span>
                </div>
                <span class="price num">{{ item.price | currencyFormat }}</span>
                <div class="qty">
                  <button class="btn btn-secondary btn-sm btn-icon" (click)="inventory.adjustQuantity(item.id, -1)" [disabled]="item.quantity === 0" [attr.aria-label]="'Remove one ' + item.name"><app-icon name="minus" [size]="16" /></button>
                  <span class="qty-num num" [class.low]="item.quantity > 0 && item.quantity <= low" [class.out]="item.quantity === 0">{{ item.quantity }}</span>
                  <button class="btn btn-secondary btn-sm btn-icon" (click)="inventory.adjustQuantity(item.id, 1)" [attr.aria-label]="'Add one ' + item.name"><app-icon name="plus" [size]="16" /></button>
                </div>
                <div class="status">
                  @if (item.quantity === 0) { <span class="badge badge-danger">Out of stock</span> }
                  @else if (item.quantity <= low) { <span class="badge badge-warn">Low</span> }
                  @else { <span class="badge badge-success">In stock</span> }
                </div>
                <div class="actions">
                  <button class="btn btn-ghost btn-sm btn-icon" (click)="openEdit(item)" [attr.aria-label]="'Edit ' + item.name"><app-icon name="edit" [size]="17" /></button>
                  <button class="btn btn-ghost btn-sm btn-icon" (click)="remove(item)" [attr.aria-label]="'Delete ' + item.name"><app-icon name="trash" [size]="17" /></button>
                </div>
              </li>
            }
          </ul>
        }
      </div>
    </div>

    @if (showForm()) {
      <div class="modal-overlay" (click)="closeForm()">
        <div class="modal-content" role="dialog" aria-modal="true" [attr.aria-label]="form().id ? 'Edit item' : 'Add item'" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2 class="modal-title">{{ form().id ? 'Edit item' : 'Add item' }}</h2>
            <button class="close-button" (click)="closeForm()" aria-label="Close">×</button>
          </div>

          <form class="modal-body stack" (ngSubmit)="save()" id="itemForm" autocomplete="off" novalidate>
            @if (!form().id) {
              @if (scanning()) {
                <app-scanner [compact]="true" (scanned)="onScanned($event)" />
                <button type="button" class="btn btn-secondary btn-sm" (click)="scanning.set(false)">Stop camera</button>
              } @else {
                <button type="button" class="btn btn-soft" (click)="scanning.set(true)"><app-icon name="camera" [size]="18" /> Scan barcode with camera</button>
              }
            }

            <div class="field">
              <label class="label" for="barcode">Barcode</label>
              <div class="row">
                <input id="barcode" class="input" name="barcode" inputmode="numeric" [class.invalid]="touched() && errors().barcode"
                  [ngModel]="form().barcode" (ngModelChange)="patch({ barcode: $event })" [disabled]="!!form().id" placeholder="Scan or type a code" />
                @if (!form().id) {
                  <button type="button" class="btn btn-secondary" (click)="patch({ barcode: inventory.generateBarcode() })" title="Make a new barcode for a product without one">
                    <app-icon name="wand" [size]="18" /> Generate
                  </button>
                }
              </div>
              @if (touched() && errors().barcode) { <span class="field-error">{{ errors().barcode }}</span> }
            </div>

            <div class="field">
              <label class="label" for="name">Product name</label>
              <input id="name" class="input" name="name" maxlength="40" [class.invalid]="touched() && errors().name"
                [ngModel]="form().name" (ngModelChange)="patch({ name: $event })" placeholder="e.g. Fresh Apples" />
              @if (touched() && errors().name) { <span class="field-error">{{ errors().name }}</span> }
            </div>

            <div class="grid-2">
              <div class="field">
                <label class="label" for="price">Price ({{ currency.currencySymbol() }})</label>
                <input id="price" class="input" name="price" type="number" inputmode="decimal" min="0" step="0.01" [class.invalid]="touched() && errors().price"
                  [ngModel]="form().price" (ngModelChange)="patch({ price: $event })" placeholder="0.00" />
                @if (touched() && errors().price) { <span class="field-error">{{ errors().price }}</span> }
              </div>
              <div class="field">
                <label class="label" for="qty">Quantity</label>
                <input id="qty" class="input" name="qty" type="number" inputmode="numeric" min="0" step="1" [class.invalid]="touched() && errors().quantity"
                  [ngModel]="form().quantity" (ngModelChange)="patch({ quantity: $event })" />
                @if (touched() && errors().quantity) { <span class="field-error">{{ errors().quantity }}</span> }
              </div>
            </div>

            <div class="field">
              <span class="label">Icon (optional)</span>
              <div class="emojis">
                @for (e of emojis; track e) {
                  <button type="button" class="emoji-btn" [class.selected]="form().emoji === e" (click)="patch({ emoji: form().emoji === e ? '' : e })" [attr.aria-label]="'Use ' + e" [attr.aria-pressed]="form().emoji === e">{{ e }}</button>
                }
              </div>
            </div>
          </form>

          <div class="modal-footer">
            <button class="btn btn-secondary" type="button" (click)="closeForm()">Cancel</button>
            <button class="btn btn-primary" type="submit" form="itemForm">{{ form().id ? 'Save changes' : 'Add to stock' }}</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .stats { margin-bottom: 1rem; }
    .list-card { overflow: hidden; }
    .toolbar { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; padding: 0.875rem 1rem; border-bottom: 1px solid var(--border); }
    .grow { flex: 1 1 240px; }
    .items { list-style: none; }
    .item {
      display: grid; grid-template-columns: 44px minmax(0, 1fr) auto auto 96px auto; align-items: center; gap: 0.875rem;
      padding: 0.75rem 1rem; border-bottom: 1px solid var(--border);
    }
    .item:last-child { border-bottom: 0; }
    .item:hover { background: var(--surface-2); }
    .emoji { width: 44px; height: 44px; display: grid; place-items: center; font-size: 1.5rem; border-radius: 12px; background: var(--brand-soft); }
    .info { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
    .code { display: inline-flex; align-items: center; gap: 0.25rem; font-family: var(--mono); font-size: 0.75rem; color: var(--text-3); }
    .price { font-weight: 650; }
    .qty { display: flex; align-items: center; gap: 0.375rem; }
    .qty-num { min-width: 2rem; text-align: center; font-weight: 700; }
    .qty-num.low { color: var(--warn); }
    .qty-num.out { color: var(--danger); }
    .actions { display: flex; }
    .emojis { display: flex; flex-wrap: wrap; gap: 0.375rem; }
    .emoji-btn {
      width: 40px; height: 40px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface);
      font-size: 1.25rem; cursor: pointer; transition: all 0.12s;
    }
    .emoji-btn:hover { border-color: var(--brand); }
    .emoji-btn.selected { border-color: var(--brand); background: var(--brand-soft-2); box-shadow: var(--ring); }
    @media (max-width: 760px) {
      .item { grid-template-columns: 44px minmax(0, 1fr) auto; grid-template-areas: 'e i p' 'e s q' '. a a'; row-gap: 0.375rem; }
      .emoji { grid-area: e; align-self: start; }
      .info { grid-area: i; }
      .price { grid-area: p; }
      .status { grid-area: s; }
      .qty { grid-area: q; justify-self: end; }
      .actions { grid-area: a; justify-self: end; }
    }
  `]
})
export class InventoryManagementComponent {
  protected readonly emojis = EMOJIS;
  protected readonly low = LOW_STOCK_THRESHOLD;

  query = signal('');
  filter = signal<Filter>('all');
  showForm = signal(false);
  scanning = signal(false);
  touched = signal(false);
  form = signal<FormState>(emptyForm());

  attention = computed(() => this.inventory.lowStockItems().length + this.inventory.outOfStockItems().length);

  visible = computed(() => {
    const q = this.query().trim().toLowerCase();
    const f = this.filter();
    return this.inventory
      .inventory()
      .filter(i => {
        if (f === 'low' && !(i.quantity > 0 && i.quantity <= LOW_STOCK_THRESHOLD)) return false;
        if (f === 'out' && i.quantity !== 0) return false;
        return !q || i.name.toLowerCase().includes(q) || i.barcode.includes(q);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  errors = computed(() => {
    const f = this.form();
    const price = Number(f.price);
    const qty = Number(f.quantity);
    const code = f.barcode.trim();
    const clash = !f.id && code && this.inventory.getItemByBarcode(code);
    return {
      barcode: !code ? 'Enter or scan a barcode.' : clash ? `Already in stock as "${clash!.name}". Edit that item instead.` : '',
      name: !f.name.trim() ? 'Give the product a name.' : '',
      price: f.price === '' || !Number.isFinite(price) || price <= 0 ? 'Enter a price above zero.' : price > 1_000_000 ? 'That price looks too high.' : '',
      quantity: f.quantity === '' || !Number.isInteger(qty) || qty < 0 ? 'Use a whole number, 0 or more.' : qty > 100_000 ? 'That quantity looks too high.' : ''
    };
  });
  valid = computed(() => !Object.values(this.errors()).some(Boolean));

  constructor(
    public inventory: InventoryService,
    private game: GameService,
    private sound: SoundService,
    private toast: ToastService,
    private confirm: ConfirmService,
    public currency: CurrencyService
  ) {}

  patch(p: Partial<FormState>): void {
    this.form.update(f => ({ ...f, ...p }));
  }

  openAdd(): void {
    this.form.set(emptyForm());
    this.touched.set(false);
    this.scanning.set(false);
    this.showForm.set(true);
  }

  openEdit(item: InventoryItem): void {
    this.form.set({
      id: item.id,
      barcode: item.barcode,
      name: item.name,
      price: String(item.price),
      quantity: String(item.quantity),
      emoji: item.emoji ?? ''
    });
    this.touched.set(false);
    this.scanning.set(false);
    this.showForm.set(true);
  }

  closeForm(): void {
    this.showForm.set(false);
    this.scanning.set(false);
  }

  onScanned(code: string): void {
    this.sound.playSound('scan');
    const existing = this.inventory.getItemByBarcode(code);
    this.patch({ barcode: code });
    this.scanning.set(false);
    if (existing) {
      // Already stocked: jump to editing it rather than creating a duplicate
      this.toast.info('Already in stock', `${existing.name} — opened for editing.`);
      this.openEdit(existing);
    }
  }

  save(): void {
    this.touched.set(true);
    if (!this.valid()) {
      this.sound.playSound('error');
      return;
    }
    const f = this.form();
    const price = Number(f.price);
    const quantity = Number(f.quantity);

    if (f.id) {
      this.inventory.updateItem(f.id, { name: f.name, price, quantity, emoji: f.emoji || undefined });
      this.toast.success('Item updated', f.name.trim());
    } else {
      this.inventory.addItem(f.barcode, f.name, price, quantity, f.emoji || undefined);
      this.game.onItemAdded();
      this.toast.success('Added to stock', `${f.name.trim()} × ${quantity}`);
    }
    this.sound.playSound('success');
    this.closeForm();
  }

  async remove(item: InventoryItem): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Delete ${item.name}?`,
      message: 'It will be removed from your shelves. Past sales keep their records.',
      confirmText: 'Delete',
      tone: 'danger'
    });
    if (ok) {
      this.inventory.deleteItem(item.id);
      this.toast.info('Item deleted', item.name);
    }
  }
}

import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CurrencyService } from '../../services/currency.service';
import { GameService } from '../../services/game.service';
import { WalletService } from '../../services/wallet.service';
import { CustomerService } from '../../services/customer.service';
import { InventoryService } from '../../services/inventory.service';
import { SalesHistoryService } from '../../services/sales-history.service';
import { CartService } from '../../services/cart.service';
import { ConfirmService } from '../../services/confirm.service';
import { ToastService } from '../../services/toast.service';
import { PersonaType } from '../../models/wallet.model';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-settings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IconComponent],
  template: `
    <div class="page narrow">
      <div class="page-header">
        <div>
          <h1 class="page-title">Settings</h1>
          <p class="page-subtitle">Make the shop work the way you like.</p>
        </div>
      </div>

      <section class="card">
        <div class="card-header"><h2 class="card-title">General</h2></div>

        <div class="setting">
          <div class="s-text"><strong>Currency</strong><span>Used for prices, receipts and your wallet.</span></div>
          <select class="select auto" [ngModel]="currency.currencyCode()" (ngModelChange)="currency.setCurrency($event)" aria-label="Currency">
            @for (c of currency.availableCurrencies; track c.code) {
              <option [value]="c.code">{{ c.code }} — {{ c.symbol }} {{ c.name }}</option>
            }
          </select>
        </div>

        <div class="setting">
          <div class="s-text"><strong>Sound effects</strong><span>Beeps for scans, sales and rewards.</span></div>
          <button class="switch" role="switch" [attr.aria-checked]="game.soundEnabled()" (click)="game.toggleSound()" aria-label="Sound effects"><i></i></button>
        </div>

        @if (isSeller()) {
          <div class="setting">
            <div class="s-text"><strong>Customer rush</strong><span>Pretend customers queue up with orders for bonus coins.</span></div>
            <button class="switch" role="switch" [attr.aria-checked]="customers.enabled()" (click)="customers.setEnabled(!customers.enabled())" aria-label="Customer rush"><i></i></button>
          </div>

          <div class="setting stack-sm">
            <div class="s-text"><strong>Shop name</strong><span>Shown on receipts and payment codes.</span></div>
            <form class="row name" (ngSubmit)="rename()">
              <input class="input" name="shop" maxlength="30" [ngModel]="shopName()" (ngModelChange)="shopName.set($event)" aria-label="Shop name" />
              <button class="btn btn-secondary" type="submit" [disabled]="!shopName().trim() || shopName().trim() === wallet.storeName()">Save</button>
            </form>
          </div>
        }
      </section>

      @if (isSeller()) {
        <section class="card danger-zone">
          <div class="card-header"><h2 class="card-title">Shop data</h2></div>
          <div class="setting">
            <div class="s-text"><strong>Remove all stock</strong><span>Empties your shelves. Sales history stays.</span></div>
            <button class="btn btn-danger-soft btn-sm" (click)="clearStock()">Remove stock</button>
          </div>
          <div class="setting">
            <div class="s-text"><strong>Clear sales history</strong><span>Deletes every sale record.</span></div>
            <button class="btn btn-danger-soft btn-sm" (click)="clearSales()">Clear history</button>
          </div>
        </section>
      }

      <section class="card danger-zone">
        <div class="card-header"><h2 class="card-title">Reset</h2></div>
        <div class="setting">
          <div class="s-text"><strong>Erase everything</strong><span>Deletes all profiles, wallets, stock, sales and progress from this device.</span></div>
          <button class="btn btn-danger btn-sm" (click)="eraseAll()">Erase all</button>
        </div>
      </section>

      <p class="about text-muted">My Shop · everything is saved on this device only.</p>
    </div>
  `,
  styles: [`
    .narrow { max-width: 680px; display: flex; flex-direction: column; gap: 1rem; }
    .narrow .page-header { margin-bottom: 0; }
    .setting { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 1rem 1.25rem; border-bottom: 1px solid var(--border); }
    .setting:last-child { border-bottom: 0; }
    .setting.stack-sm { flex-direction: column; align-items: stretch; }
    .s-text { display: flex; flex-direction: column; line-height: 1.35; min-width: 0; }
    .s-text span { font-size: 0.8125rem; color: var(--text-3); }
    .auto { width: auto; max-width: 240px; }
    .name .input { flex: 1; }
    .switch { flex: none; position: relative; width: 48px; height: 28px; border: 0; border-radius: 999px; background: #cbd5e1; cursor: pointer; transition: background 0.18s; }
    .switch i { position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; box-shadow: var(--shadow-xs); transition: transform 0.18s; }
    .switch[aria-checked='true'] { background: var(--brand); }
    .switch[aria-checked='true'] i { transform: translateX(20px); }
    .danger-zone .card-title { color: var(--danger); }
    .about { text-align: center; font-size: 0.8125rem; padding: 0.5rem; }
    @media (max-width: 520px) { .setting:not(.stack-sm) { flex-wrap: wrap; } .auto { max-width: none; width: 100%; } }
  `]
})
export class SettingsComponent {
  shopName = signal('');
  isSeller = computed(() => this.wallet.persona()?.type === PersonaType.SELLER);

  constructor(
    public currency: CurrencyService,
    public game: GameService,
    public wallet: WalletService,
    public customers: CustomerService,
    private inventory: InventoryService,
    private history: SalesHistoryService,
    private cart: CartService,
    private confirm: ConfirmService,
    private toast: ToastService
  ) {
    this.shopName.set(this.wallet.storeName());
  }

  rename(): void {
    this.wallet.renameStore(this.shopName());
    this.toast.success('Shop renamed', this.wallet.storeName());
  }

  async clearStock(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Remove all stock?',
      message: `This deletes all ${this.inventory.inventoryCount()} products from your shelves.`,
      confirmText: 'Remove stock',
      tone: 'danger'
    });
    if (!ok) return;
    this.inventory.clearAll();
    this.cart.clearCart();
    this.toast.info('Stock removed');
  }

  async clearSales(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Clear sales history?',
      message: 'Every sale record will be deleted. This cannot be undone.',
      confirmText: 'Clear history',
      tone: 'danger'
    });
    if (!ok) return;
    this.history.clearHistory();
    this.toast.info('Sales history cleared');
  }

  async eraseAll(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Erase everything?',
      message: 'All profiles, wallets, stock, sales and progress on this device will be deleted. This cannot be undone.',
      confirmText: 'Erase all',
      tone: 'danger'
    });
    if (!ok) return;
    try {
      localStorage.clear();
    } catch {
      /* ignore */
    }
    location.reload();
  }
}

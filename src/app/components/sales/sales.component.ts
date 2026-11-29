import { ChangeDetectionStrategy, Component, HostListener, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InventoryService } from '../../services/inventory.service';
import { CartService, AddToCartResult } from '../../services/cart.service';
import { CustomerService } from '../../services/customer.service';
import { WalletService } from '../../services/wallet.service';
import { GameService } from '../../services/game.service';
import { SoundService } from '../../services/sound.service';
import { ToastService } from '../../services/toast.service';
import { ConfirmService } from '../../services/confirm.service';
import { CurrencyService } from '../../services/currency.service';
import { CurrencyFormatPipe } from '../../pipes/currency-format.pipe';
import { InventoryItem, PaymentMethod, Sale } from '../../models/inventory-item.model';
import { Customer } from '../../models/customer.model';
import { PaymentRequest } from '../../models/wallet.model';
import { IconComponent } from '../../shared/icon.component';
import { ScannerComponent } from '../../shared/scanner.component';
import { QrCodeComponent } from '../../shared/qr-code.component';
import { roundMoney } from '../../shared/money';

type Step = 'method' | 'cash' | 'qr' | 'receipt';

@Component({
  selector: 'app-sales',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, CurrencyFormatPipe, IconComponent, ScannerComponent, QrCodeComponent],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Sell</h1>
          <p class="page-subtitle">Tap a product or scan its barcode to add it to the bill.</p>
        </div>
        <div class="page-actions">
          <button class="btn" [class.btn-primary]="scanning()" [class.btn-secondary]="!scanning()" (click)="scanning.set(!scanning())">
            <app-icon name="camera" [size]="18" /> {{ scanning() ? 'Stop scanner' : 'Scan' }}
          </button>
        </div>
      </div>

      <!-- Customer rush -->
      @if (customers.enabled() && customers.customers().length > 0) {
        <section class="rush" aria-label="Waiting customers">
          @for (c of customers.customers(); track c.id) {
            <article class="customer" [class.ready]="ready(c)" [class.urgent]="c.patience < 30">
              <header>
                <span class="avatar" aria-hidden="true">{{ c.avatar }}</span>
                <div class="who">
                  <strong>{{ c.name }}</strong>
                  <span class="reward">+{{ c.order.reward }} coins</span>
                </div>
                <button class="x" (click)="customers.dismissCustomer(c.id)" [attr.aria-label]="'Send ' + c.name + ' away'"><app-icon name="x" [size]="14" /></button>
              </header>
              <ul>
                @for (s of customers.orderStatus(c, cart.cart()); track s.line.barcode) {
                  <li [class.done]="s.ready">
                    <app-icon [name]="s.ready ? 'check' : 'plus'" [size]="13" [strokeWidth]="2.5" />
                    <span class="truncate">{{ s.line.emoji || '' }} {{ s.line.name }}</span>
                    <span class="num">{{ s.inCart }}/{{ s.line.quantity }}</span>
                  </li>
                }
              </ul>
              <div class="progress patience"><span [style.width.%]="c.patience"></span></div>
              <div class="cust-foot">
                @if (ready(c)) {
                  <span class="ready-text"><app-icon name="check" [size]="14" [strokeWidth]="2.5" /> Order ready — check out!</span>
                } @else {
                  <button class="btn btn-soft btn-sm" (click)="fillOrder(c)">Add their items</button>
                }
              </div>
            </article>
          }
        </section>
      }

      @if (scanning()) {
        <div class="scan-box card card-pad">
          <app-scanner [compact]="true" (scanned)="onScanned($event)" />
        </div>
      }

      <div class="layout">
        <!-- Products -->
        <section>
          <div class="finder">
            <div class="input-group grow">
              <span class="input-icon"><app-icon name="search" [size]="18" /></span>
              <input class="input" type="search" placeholder="Search products" [ngModel]="query()" (ngModelChange)="query.set($event)" aria-label="Search products" />
            </div>
            <form class="code-entry" (ngSubmit)="submitCode()" autocomplete="off">
              <input class="input" name="code" inputmode="numeric" placeholder="Type barcode" [ngModel]="code()" (ngModelChange)="code.set($event)" aria-label="Barcode" />
              <button class="btn btn-secondary" type="submit" [disabled]="!code().trim()"><app-icon name="plus" [size]="18" /></button>
            </form>
          </div>

          @if (inventory.inventoryCount() === 0) {
            <div class="card empty-state">
              <span class="empty-icon"><app-icon name="package" [size]="30" /></span>
              <h3>Nothing to sell yet</h3>
              <p>Stock some products first, then come back to ring up sales.</p>
            </div>
          } @else if (products().length === 0) {
            <div class="card empty-state"><h3>No matching products</h3></div>
          } @else {
            <div class="products">
              @for (p of products(); track p.id) {
                <button class="product" (click)="add(p)" [disabled]="p.quantity === 0" [class.in-cart]="cart.quantityInCart(p.barcode) > 0">
                  @if (cart.quantityInCart(p.barcode) > 0) {
                    <span class="count">{{ cart.quantityInCart(p.barcode) }}</span>
                  }
                  <span class="p-emoji" aria-hidden="true">{{ p.emoji || '📦' }}</span>
                  <strong class="p-name">{{ p.name }}</strong>
                  <span class="p-price num">{{ p.price | currencyFormat }}</span>
                  <span class="p-stock" [class.low]="p.quantity <= 5 && p.quantity > 0" [class.out]="p.quantity === 0">
                    {{ p.quantity === 0 ? 'Out of stock' : p.quantity + ' left' }}
                  </span>
                </button>
              }
            </div>
          }
        </section>

        <!-- Cart -->
        <aside class="cart card" [class.open]="cartOpen()" aria-label="Current bill">
          <div class="card-header">
            <h2 class="card-title">Current bill</h2>
            <div class="row">
              @if (cart.cartCount() > 0) {
                <button class="btn btn-ghost btn-sm" (click)="clearCart()">Clear</button>
              }
              <button class="close-button sheet-close" (click)="cartOpen.set(false)" aria-label="Close bill">×</button>
            </div>
          </div>

          @if (cart.cart().length === 0) {
            <div class="empty-state small">
              <span class="empty-icon"><app-icon name="cart" [size]="26" /></span>
              <p>The bill is empty.</p>
            </div>
          } @else {
            <ul class="lines">
              @for (line of cart.cart(); track line.item.barcode) {
                <li>
                  <span class="l-emoji">{{ line.item.emoji || '📦' }}</span>
                  <div class="l-info">
                    <strong class="truncate">{{ line.item.name }}</strong>
                    <span class="text-muted num">{{ line.item.price | currencyFormat }} each</span>
                  </div>
                  <div class="stepper">
                    <button (click)="changeQty(line.item, -1)" [attr.aria-label]="'Less ' + line.item.name"><app-icon name="minus" [size]="14" /></button>
                    <span class="num">{{ line.quantity }}</span>
                    <button (click)="changeQty(line.item, 1)" [disabled]="line.quantity >= line.item.quantity" [attr.aria-label]="'More ' + line.item.name"><app-icon name="plus" [size]="14" /></button>
                  </div>
                  <span class="l-total num">{{ line.item.price * line.quantity | currencyFormat }}</span>
                </li>
              }
            </ul>
          }

          <div class="cart-foot">
            <div class="total-row">
              <span>Total <span class="text-muted">({{ cart.cartCount() }} {{ cart.cartCount() === 1 ? 'item' : 'items' }})</span></span>
              <strong class="num">{{ cart.cartTotal() | currencyFormat }}</strong>
            </div>
            <button class="btn btn-success btn-lg btn-block" [disabled]="cart.cartCount() === 0" (click)="openCheckout()">
              Charge {{ cart.cartTotal() | currencyFormat }}
            </button>
          </div>
        </aside>
      </div>
    </div>

    <!-- Mobile bill bar -->
    @if (cart.cartCount() > 0 && !cartOpen()) {
      <button class="bill-bar" (click)="cartOpen.set(true)">
        <span class="bar-count">{{ cart.cartCount() }}</span>
        <span>View bill</span>
        <strong class="num">{{ cart.cartTotal() | currencyFormat }}</strong>
      </button>
    }
    @if (cartOpen()) { <div class="sheet-backdrop" (click)="cartOpen.set(false)"></div> }

    <!-- Checkout -->
    @if (step() !== null) {
      <div class="modal-overlay" (click)="step() === 'receipt' ? finish() : cancelCheckout()">
        <div class="modal-content" [class.modal-sm]="step() !== 'receipt'" role="dialog" aria-modal="true" aria-label="Checkout" (click)="$event.stopPropagation()">

          @switch (step()) {
            @case ('method') {
              <div class="modal-header">
                <h2 class="modal-title">How is the customer paying?</h2>
                <button class="close-button" (click)="cancelCheckout()" aria-label="Close">×</button>
              </div>
              <div class="modal-body stack">
                <div class="amount-due"><span>Amount due</span><strong class="num">{{ cart.cartTotal() | currencyFormat }}</strong></div>
                <button class="method" (click)="chooseCash()">
                  <span class="m-icon"><app-icon name="cash" [size]="24" /></span>
                  <span><strong>Cash</strong><small>Enter what they hand over and see the change.</small></span>
                </button>
                <button class="method" (click)="chooseQr()">
                  <span class="m-icon"><app-icon name="qr" [size]="24" /></span>
                  <span><strong>QR / UPI</strong><small>Show a code for the customer to scan.</small></span>
                </button>
              </div>
            }

            @case ('cash') {
              <div class="modal-header">
                <h2 class="modal-title">Cash payment</h2>
                <button class="close-button" (click)="cancelCheckout()" aria-label="Close">×</button>
              </div>
              <div class="modal-body stack">
                <div class="amount-due"><span>Amount due</span><strong class="num">{{ cart.cartTotal() | currencyFormat }}</strong></div>
                <div class="field">
                  <label class="label" for="tender">Cash received ({{ currency.currencySymbol() }})</label>
                  <input id="tender" class="input input-lg" type="number" inputmode="decimal" min="0" step="0.01" [ngModel]="tendered()" (ngModelChange)="tendered.set($event)" placeholder="0.00" />
                </div>
                <div class="quick">
                  @for (q of quickAmounts(); track q) {
                    <button class="chip" (click)="tendered.set(q)">{{ q | currencyFormat }}</button>
                  }
                </div>
                @if (tenderedNum() > 0) {
                  @if (change() >= 0) {
                    <div class="change ok"><span>Give back</span><strong class="num">{{ change() | currencyFormat }}</strong></div>
                  } @else {
                    <div class="change bad"><span>Still needed</span><strong class="num">{{ -change() | currencyFormat }}</strong></div>
                  }
                }
              </div>
              <div class="modal-footer">
                <button class="btn btn-secondary" (click)="step.set('method')">Back</button>
                <button class="btn btn-success" [disabled]="change() < 0 || tenderedNum() <= 0 || busy()" (click)="completeCash()">Complete sale</button>
              </div>
            }

            @case ('qr') {
              <div class="modal-header">
                <h2 class="modal-title">Scan to pay</h2>
                <button class="close-button" (click)="cancelCheckout()" aria-label="Close">×</button>
              </div>
              <div class="modal-body stack center">
                <div class="amount-due"><span>Amount due</span><strong class="num">{{ cart.cartTotal() | currencyFormat }}</strong></div>
                @if (request(); as r) {
                  <app-qr-code [value]="qrData()" [size]="232" label="Payment QR code" />
                  <p class="text-muted small-text">The customer opens <strong>Pay</strong> in their Shopper profile and scans this code. Once their payment goes through, confirm it below.</p>
                }
              </div>
              <div class="modal-footer">
                <button class="btn btn-secondary" (click)="step.set('method')">Back</button>
                <button class="btn btn-success" [disabled]="busy()" (click)="completeQr()"><app-icon name="check" [size]="18" /> Payment received</button>
              </div>
            }

            @case ('receipt') {
              @if (receipt(); as s) {
                <div class="modal-header no-print">
                  <h2 class="modal-title">Sale complete</h2>
                  <button class="close-button" (click)="finish()" aria-label="Close">×</button>
                </div>
                <div class="modal-body">
                  <div class="receipt print-area">
                    <div class="r-head">
                      <strong>{{ wallet.storeName() }}</strong>
                      <span>{{ s.timestamp.toLocaleString() }}</span>
                      <span>Receipt #{{ s.id.slice(-6).toUpperCase() }}</span>
                    </div>
                    <ul>
                      @for (l of s.items; track l.item.barcode) {
                        <li><span>{{ l.quantity }} × {{ l.item.name }}</span><span class="num">{{ l.item.price * l.quantity | currencyFormat }}</span></li>
                      }
                    </ul>
                    <div class="r-total"><span>Total</span><strong class="num">{{ s.total | currencyFormat }}</strong></div>
                    <div class="r-line"><span>Paid by</span><span>{{ s.paymentMethod === 'cash' ? 'Cash' : 'QR / UPI' }}</span></div>
                    @if (s.paymentMethod === 'cash' && s.tendered !== undefined) {
                      <div class="r-line"><span>Cash received</span><span class="num">{{ s.tendered | currencyFormat }}</span></div>
                      <div class="r-line"><span>Change</span><span class="num">{{ s.change || 0 | currencyFormat }}</span></div>
                    }
                    <p class="r-thanks">Thank you for shopping!</p>
                  </div>
                </div>
                <div class="modal-footer no-print">
                  <button class="btn btn-secondary" (click)="print()"><app-icon name="printer" [size]="18" /> Print</button>
                  <button class="btn btn-primary" (click)="finish()">New sale</button>
                </div>
              }
            }
          }
        </div>
      </div>
    }
  `,
  styles: [`
    .layout { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 1.25rem; align-items: start; }
    .finder { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 1rem; }
    .grow { flex: 1 1 220px; }
    .code-entry { display: flex; gap: 0.5rem; flex: 0 1 240px; }
    .scan-box { margin-bottom: 1rem; max-width: 520px; }

    /* Products */
    .products { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 0.75rem; }
    .product {
      position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 0.125rem;
      padding: 0.875rem; text-align: left; font-family: inherit; color: var(--text);
      background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg);
      box-shadow: var(--shadow-xs); cursor: pointer; transition: transform 0.1s, border-color 0.15s, box-shadow 0.15s;
    }
    .product:hover:not(:disabled) { border-color: var(--brand); box-shadow: var(--shadow); }
    .product:active:not(:disabled) { transform: scale(0.97); }
    .product:disabled { opacity: 0.55; cursor: not-allowed; }
    .product.in-cart { border-color: var(--brand); background: var(--brand-soft); }
    .count {
      position: absolute; top: 0.5rem; right: 0.5rem; min-width: 24px; height: 24px; padding: 0 6px;
      display: grid; place-items: center; border-radius: 999px; background: var(--brand); color: var(--brand-contrast);
      font-size: 0.75rem; font-weight: 700;
    }
    .p-emoji { font-size: 2rem; line-height: 1.2; margin-bottom: 0.25rem; }
    .p-name { font-size: 0.9375rem; line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .p-price { font-weight: 700; color: var(--brand-strong); }
    .p-stock { font-size: 0.75rem; color: var(--text-3); }
    .p-stock.low { color: var(--warn); font-weight: 600; }
    .p-stock.out { color: var(--danger); font-weight: 600; }

    /* Cart */
    .cart { position: sticky; top: calc(var(--topbar-h) + 1rem); display: flex; flex-direction: column; max-height: calc(100dvh - var(--topbar-h) - 2rem); }
    .sheet-close { display: none; }
    .lines { list-style: none; overflow-y: auto; flex: 1; min-height: 0; }
    .lines li { display: grid; grid-template-columns: 36px minmax(0, 1fr) auto auto; align-items: center; gap: 0.625rem; padding: 0.625rem 1rem; border-bottom: 1px solid var(--border); }
    .l-emoji { font-size: 1.5rem; text-align: center; }
    .l-info { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; font-size: 0.9375rem; }
    .l-info span { font-size: 0.75rem; }
    .l-total { font-weight: 650; min-width: 4.5rem; text-align: right; }
    .stepper { display: inline-flex; align-items: center; background: var(--surface-2); border: 1px solid var(--border); border-radius: 10px; }
    .stepper button { width: 30px; height: 32px; display: grid; place-items: center; border: 0; background: transparent; color: var(--text-2); cursor: pointer; border-radius: 9px; }
    .stepper button:hover:not(:disabled) { background: var(--brand-soft-2); color: var(--brand-strong); }
    .stepper button:disabled { opacity: 0.35; cursor: not-allowed; }
    .stepper span { min-width: 1.75rem; text-align: center; font-weight: 700; font-size: 0.875rem; }
    .cart-foot { padding: 1rem; border-top: 1px solid var(--border); background: var(--surface-2); border-radius: 0 0 var(--radius-lg) var(--radius-lg); display: flex; flex-direction: column; gap: 0.75rem; }
    .total-row { display: flex; justify-content: space-between; align-items: baseline; font-size: 1rem; }
    .total-row strong { font-size: 1.625rem; letter-spacing: -0.02em; }
    .empty-state.small { padding: 2rem 1rem; }
    .empty-state.small .empty-icon { width: 52px; height: 52px; }

    /* Customers */
    .rush { display: flex; gap: 0.75rem; overflow-x: auto; padding-bottom: 0.5rem; margin-bottom: 1rem; }
    .customer {
      flex: 0 0 236px; display: flex; flex-direction: column; gap: 0.5rem; padding: 0.75rem;
      background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg);
      box-shadow: var(--shadow-xs); animation: popIn 0.25s ease-out;
    }
    .customer.ready { border-color: var(--success-solid); background: var(--success-soft); }
    .customer.urgent:not(.ready) { border-color: #fca5a5; }
    .customer header { display: flex; align-items: center; gap: 0.5rem; }
    .avatar { font-size: 1.625rem; }
    .who { flex: 1; display: flex; flex-direction: column; line-height: 1.25; min-width: 0; }
    .reward { font-size: 0.75rem; font-weight: 600; color: #92400e; }
    .x { width: 26px; height: 26px; display: grid; place-items: center; border: 0; border-radius: 8px; background: transparent; color: var(--text-3); cursor: pointer; }
    .x:hover { background: var(--danger-soft); color: var(--danger); }
    .customer ul { list-style: none; display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.8125rem; }
    .customer li { display: flex; align-items: center; gap: 0.375rem; color: var(--text-2); }
    .customer li span:nth-child(2) { flex: 1; min-width: 0; }
    .customer li.done { color: var(--success); font-weight: 600; }
    .patience { height: 5px; }
    .customer.urgent .patience > span { background: var(--danger-solid); }
    .cust-foot { min-height: 32px; display: flex; align-items: center; }
    .cust-foot .btn { width: 100%; }
    .ready-text { display: inline-flex; align-items: center; gap: 0.25rem; font-size: 0.8125rem; font-weight: 650; color: var(--success); }

    /* Checkout */
    .amount-due { display: flex; justify-content: space-between; align-items: baseline; padding: 0.875rem 1rem; border-radius: var(--radius); background: var(--brand-soft); color: var(--brand-strong); }
    .amount-due strong { font-size: 1.75rem; letter-spacing: -0.02em; }
    .method {
      display: flex; align-items: center; gap: 0.875rem; padding: 1rem; width: 100%; text-align: left;
      font-family: inherit; color: var(--text); background: var(--surface); border: 2px solid var(--border);
      border-radius: var(--radius-lg); cursor: pointer; transition: border-color 0.15s, background 0.15s;
    }
    .method:hover { border-color: var(--brand); background: var(--brand-soft); }
    .method small { display: block; color: var(--text-3); font-size: 0.8125rem; }
    .m-icon { width: 46px; height: 46px; display: grid; place-items: center; border-radius: 12px; background: var(--brand-soft-2); color: var(--brand-strong); flex: none; }
    .quick { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .change { display: flex; justify-content: space-between; align-items: baseline; padding: 0.875rem 1rem; border-radius: var(--radius); }
    .change strong { font-size: 1.5rem; }
    .change.ok { background: var(--success-soft); color: var(--success); }
    .change.bad { background: var(--danger-soft); color: var(--danger); }
    .center { align-items: center; text-align: center; }
    .center .amount-due { width: 100%; text-align: left; }
    .small-text { font-size: 0.8125rem; }

    .receipt { font-family: var(--mono); font-size: 0.8125rem; max-width: 340px; margin: 0 auto; padding: 1rem; border: 1px dashed var(--border-strong); border-radius: var(--radius); background: #fff; }
    .r-head { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 0.125rem; padding-bottom: 0.75rem; border-bottom: 1px dashed var(--border-strong); }
    .r-head strong { font-size: 1rem; }
    .receipt ul { list-style: none; padding: 0.75rem 0; border-bottom: 1px dashed var(--border-strong); display: flex; flex-direction: column; gap: 0.25rem; }
    .receipt li, .r-line, .r-total { display: flex; justify-content: space-between; gap: 1rem; }
    .r-total { padding: 0.5rem 0; font-size: 1rem; }
    .r-line { color: var(--text-2); }
    .r-thanks { text-align: center; margin-top: 0.75rem; }

    .bill-bar, .sheet-backdrop { display: none; }

    @media (max-width: 900px) {
      .layout { grid-template-columns: 1fr; }
      .products { grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); }
      .cart {
        position: fixed; left: 0; right: 0; bottom: 0; top: auto; z-index: 1100; max-height: 85dvh;
        border-radius: var(--radius-xl) var(--radius-xl) 0 0; transform: translateY(105%);
        transition: transform 0.25s cubic-bezier(0.2, 0.9, 0.3, 1); box-shadow: var(--shadow-lg);
      }
      .cart.open { transform: none; }
      .cart-foot { padding-bottom: calc(1rem + var(--safe-bottom)); }
      .sheet-close { display: grid; }
      .sheet-backdrop { display: block; position: fixed; inset: 0; z-index: 1090; background: rgba(15, 23, 42, 0.5); }
      .bill-bar {
        position: fixed; z-index: 70; left: 0.75rem; right: 0.75rem; bottom: calc(var(--bottomnav-h) + var(--safe-bottom) + 0.625rem);
        display: flex; align-items: center; gap: 0.75rem; min-height: 54px; padding: 0 1rem;
        border: 0; border-radius: var(--radius-lg); background: var(--brand); color: var(--brand-contrast);
        font-family: inherit; font-size: 1rem; font-weight: 600; box-shadow: var(--shadow-lg); cursor: pointer;
      }
      .bill-bar strong { margin-left: auto; font-size: 1.125rem; }
      .bar-count { min-width: 28px; height: 28px; display: grid; place-items: center; border-radius: 999px; background: color-mix(in srgb, var(--brand-contrast) 22%, transparent); font-size: 0.875rem; font-weight: 700; }
    }
  `]
})
export class SalesComponent implements OnInit, OnDestroy {
  query = signal('');
  code = signal('');
  scanning = signal(false);
  cartOpen = signal(false);

  step = signal<Step | null>(null);
  tendered = signal<number | string>('');
  request = signal<PaymentRequest | null>(null);
  receipt = signal<Sale | null>(null);
  busy = signal(false);

  products = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.inventory
      .inventory()
      .filter(i => !q || i.name.toLowerCase().includes(q) || i.barcode.includes(q))
      .sort((a, b) => Number(b.quantity > 0) - Number(a.quantity > 0) || a.name.localeCompare(b.name));
  });

  tenderedNum = computed(() => Number(this.tendered()) || 0);
  change = computed(() => roundMoney(this.tenderedNum() - this.cart.cartTotal()));
  qrData = computed(() => JSON.stringify(this.request() ?? {}));

  /** Exact amount plus a few sensible "round" notes a customer might hand over. */
  quickAmounts = computed(() => {
    const total = this.cart.cartTotal();
    const out = new Set<number>([total]);
    for (const step of [10, 50, 100, 500, 1000]) {
      const v = Math.ceil(total / step) * step;
      if (v > total) out.add(v);
      if (out.size >= 4) break;
    }
    return [...out];
  });

  constructor(
    public inventory: InventoryService,
    public cart: CartService,
    public customers: CustomerService,
    public wallet: WalletService,
    public currency: CurrencyService,
    private game: GameService,
    private sound: SoundService,
    private toast: ToastService,
    private confirm: ConfirmService
  ) {}

  ngOnInit(): void {
    this.customers.start();
    this.recoverPayment();
  }

  ngOnDestroy(): void {
    this.customers.stop();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.step() === 'receipt') this.finish();
    else if (this.step()) this.cancelCheckout();
    else if (this.cartOpen()) this.cartOpen.set(false);
  }

  ready(c: Customer): boolean {
    return this.customers.isReady(c, this.cart.cart());
  }

  // -- Cart -------------------------------------------------------------------

  add(item: InventoryItem, quantity = 1): void {
    this.report(this.cart.addToCart(item, quantity), item);
  }

  changeQty(item: InventoryItem, delta: number): void {
    if (delta > 0) {
      this.add(item, delta);
    } else {
      this.cart.updateCartItemQuantity(item.barcode, this.cart.quantityInCart(item.barcode) + delta);
      this.sound.playSound('click');
    }
  }

  private report(result: AddToCartResult, item: InventoryItem): void {
    switch (result) {
      case 'ok':
        this.sound.playSound('scan');
        break;
      case 'out_of_stock':
        this.sound.playSound('error');
        this.toast.error('Out of stock', `${item.name} is sold out.`);
        break;
      case 'not_enough':
        this.sound.playSound('error');
        this.toast.warn('Not enough stock', `Only ${item.quantity} ${item.name} on the shelf.`);
        break;
      default:
        this.sound.playSound('error');
    }
  }

  async clearCart(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Clear the bill?',
      message: 'All items will be removed from the current bill.',
      confirmText: 'Clear',
      tone: 'danger'
    });
    if (ok) this.cart.clearCart();
  }

  /** Put everything a customer asked for on the bill. */
  fillOrder(c: Customer): void {
    for (const s of this.customers.orderStatus(c, this.cart.cart())) {
      const missing = s.line.quantity - s.inCart;
      if (missing <= 0) continue;
      const item = this.inventory.getItemByBarcode(s.line.barcode);
      if (item) this.add(item, missing);
    }
  }

  // -- Scanning ---------------------------------------------------------------

  onScanned(code: string): void {
    this.addByCode(code);
  }

  submitCode(): void {
    if (this.addByCode(this.code())) this.code.set('');
  }

  private addByCode(raw: string): boolean {
    const code = raw.trim();
    if (!code) return false;
    const item = this.inventory.getItemByBarcode(code);
    if (!item) {
      this.sound.playSound('error');
      this.toast.error('Unknown barcode', `${code} isn't in your stock yet.`);
      return false;
    }
    const before = this.cart.quantityInCart(item.barcode);
    this.add(item);
    if (this.cart.quantityInCart(item.barcode) > before) {
      this.game.onItemScanned();
      return true;
    }
    return false;
  }

  // -- Checkout ---------------------------------------------------------------

  openCheckout(): void {
    if (this.cart.cartCount() === 0) return;
    this.cartOpen.set(false);
    this.scanning.set(false);
    this.step.set('method');
  }

  chooseCash(): void {
    this.tendered.set('');
    this.step.set('cash');
  }

  chooseQr(): void {
    this.request.set(this.wallet.createPaymentRequest(this.cart.cartTotal(), 'pending'));
    this.step.set('qr');
  }

  cancelCheckout(): void {
    if (this.busy()) return;
    this.wallet.clearPaymentRequest();
    this.request.set(null);
    this.step.set(null);
  }

  completeCash(): void {
    const tendered = this.tenderedNum();
    if (this.change() < 0 || tendered <= 0) return;
    this.complete('cash', tendered);
  }

  completeQr(): void {
    this.complete('upi');
  }

  /** Recovers a QR payment that finished while this screen was closed (e.g. after a profile switch). */
  private recoverPayment(): void {
    const r = this.wallet.getPaymentRequest();
    const me = this.wallet.persona();
    if (!r || !me || r.sellerId !== me.id || r.status !== 'completed') return;
    if (this.cart.cartCount() > 0 && roundMoney(this.cart.cartTotal()) === roundMoney(r.amount)) {
      this.complete('upi');
      this.toast.success('Payment received', 'Your customer paid while you were away.');
    }
  }

  private complete(method: PaymentMethod, tendered?: number): void {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const total = this.cart.cartTotal();
      const sale = this.cart.finalizeSale({ method, tendered });
      if (!sale) {
        this.sound.playSound('error');
        this.toast.error('Could not finish the sale', 'Stock changed while checking out. Please review the bill.');
        this.step.set(null);
        return;
      }

      this.wallet.confirmManualPayment(total, method === 'cash' ? 'cash' : 'upi');
      this.game.onSaleCompleted(total);
      this.customers.serveFromSale(sale);
      this.sound.playSound('purchase');
      this.receipt.set(sale);
      this.request.set(null);
      this.step.set('receipt');
    } finally {
      this.busy.set(false);
    }
  }

  print(): void {
    window.print();
  }

  finish(): void {
    this.receipt.set(null);
    this.step.set(null);
  }
}

import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { WalletService } from '../../services/wallet.service';
import { SoundService } from '../../services/sound.service';
import { ToastService } from '../../services/toast.service';
import { CurrencyService } from '../../services/currency.service';
import { CurrencyFormatPipe } from '../../pipes/currency-format.pipe';
import { WalletTransaction } from '../../models/wallet.model';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-wallet',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, CurrencyFormatPipe, IconComponent],
  template: `
    <div class="page narrow">
      <div class="page-header">
        <div>
          <h1 class="page-title">Wallet</h1>
          <p class="page-subtitle">{{ wallet.persona()?.name }}'s money, in and out.</p>
        </div>
      </div>

      <section class="hero">
        <span class="label">Balance</span>
        <strong class="balance num">{{ wallet.balance() | currencyFormat }}</strong>
        <div class="split">
          <span><app-icon name="arrow-right" [size]="14" /> In {{ totals().in | currencyFormat }}</span>
          <span><app-icon name="arrow-left" [size]="14" /> Out {{ totals().out | currencyFormat }}</span>
        </div>
      </section>

      <section class="card card-pad stack add">
        <h2 class="card-title">Add money</h2>
        <div class="quick">
          @for (a of presets; track a) {
            <button class="chip" [class.active]="amount() === a" (click)="amount.set(a)">+{{ a | currencyFormat: 0 }}</button>
          }
        </div>
        <form class="row" (ngSubmit)="add()">
          <div class="input-group grow">
            <span class="input-icon">{{ currency.currencySymbol() }}</span>
            <input class="input" name="amt" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Other amount"
              [ngModel]="amount()" (ngModelChange)="amount.set($event)" aria-label="Amount to add" />
          </div>
          <button class="btn btn-primary" type="submit" [disabled]="!(+amount() > 0)">Add</button>
        </form>
        <span class="hint">This is pretend money for playing — no real payment happens.</span>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Activity</h2>
          <span class="text-muted small">{{ wallet.transactions().length }} transactions</span>
        </div>
        @if (wallet.transactions().length === 0) {
          <div class="empty-state">
            <span class="empty-icon"><app-icon name="receipt" [size]="28" /></span>
            <h3>No activity yet</h3>
            <p>Payments and top-ups will show up here.</p>
          </div>
        } @else {
          <ul class="tx">
            @for (t of wallet.transactions(); track t.id) {
              <li>
                <span class="t-icon" [class.out]="isOut(t)"><app-icon [name]="isOut(t) ? 'arrow-right' : 'plus'" [size]="18" /></span>
                <div class="t-info">
                  <strong class="truncate">{{ t.description }}</strong>
                  <span class="text-muted small">{{ t.timestamp.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) }}</span>
                </div>
                <span class="t-amt num" [class.out]="isOut(t)">{{ isOut(t) ? '−' : '+' }}{{ t.amount | currencyFormat }}</span>
              </li>
            }
          </ul>
        }
      </section>
    </div>
  `,
  styles: [`
    .narrow { max-width: 640px; display: flex; flex-direction: column; gap: 1rem; }
    .narrow .page-header { margin-bottom: 0; }
    .hero {
      padding: 1.5rem; border-radius: var(--radius-xl); color: var(--brand-contrast);
      background: linear-gradient(135deg, var(--brand), var(--brand-strong)); box-shadow: var(--shadow);
      display: flex; flex-direction: column; gap: 0.25rem;
    }
    .hero .label { color: inherit; opacity: 0.8; text-transform: uppercase; letter-spacing: 0.06em; font-size: 0.75rem; }
    .balance { font-size: 2.5rem; letter-spacing: -0.03em; line-height: 1.15; }
    .split { display: flex; gap: 1.25rem; margin-top: 0.5rem; font-size: 0.8125rem; opacity: 0.9; }
    .split span { display: inline-flex; align-items: center; gap: 0.25rem; }
    .quick { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .grow { flex: 1; }
    .small { font-size: 0.8125rem; }
    .tx { list-style: none; }
    .tx li { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; align-items: center; gap: 0.75rem; padding: 0.75rem 1.25rem; border-bottom: 1px solid var(--border); }
    .tx li:last-child { border-bottom: 0; }
    .t-info { display: flex; flex-direction: column; line-height: 1.3; min-width: 0; }
    .t-icon { width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; background: var(--success-soft); color: var(--success); }
    .t-icon.out { background: var(--danger-soft); color: var(--danger); }
    .t-icon:not(.out) app-icon { transform: none; }
    .t-amt { font-weight: 700; color: var(--success); }
    .t-amt.out { color: var(--text); }
  `]
})
export class WalletComponent {
  protected readonly presets = [50, 100, 500, 1000];
  amount = signal<number | string>('');

  totals = computed(() => {
    let inn = 0, out = 0;
    for (const t of this.wallet.transactions()) {
      if (t.type === 'debit') out += t.amount;
      else inn += t.amount;
    }
    return { in: inn, out };
  });

  constructor(
    public wallet: WalletService,
    public currency: CurrencyService,
    private sound: SoundService,
    private toast: ToastService
  ) {}

  isOut(t: WalletTransaction): boolean {
    return t.type === 'debit';
  }

  add(): void {
    const value = Number(this.amount());
    if (!this.wallet.loadMoney(value)) {
      this.sound.playSound('error');
      this.toast.error('Could not add money', 'Enter an amount above zero.');
      return;
    }
    this.sound.playSound('coin');
    this.toast.success('Money added', this.currency.format(value));
    this.amount.set('');
  }
}

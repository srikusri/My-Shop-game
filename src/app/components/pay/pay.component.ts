import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { WalletService } from '../../services/wallet.service';
import { SoundService } from '../../services/sound.service';
import { GameService } from '../../services/game.service';
import { ToastService } from '../../services/toast.service';
import { CurrencyFormatPipe } from '../../pipes/currency-format.pipe';
import { PaymentRequest } from '../../models/wallet.model';
import { IconComponent } from '../../shared/icon.component';
import { ScannerComponent } from '../../shared/scanner.component';
import { BarcodeFormat } from '@zxing/library';
import { safeParse } from '../../shared/safe-json';

type View = 'scan' | 'confirm' | 'done';

/** Shopper screen: scan a shop's QR code and pay from the wallet. */
@Component({
  selector: 'app-pay',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, CurrencyFormatPipe, IconComponent, ScannerComponent],
  template: `
    <div class="page narrow">
      <div class="page-header">
        <div>
          <h1 class="page-title">Pay</h1>
          <p class="page-subtitle">Scan the shop's QR code to pay from your wallet.</p>
        </div>
      </div>

      @switch (view()) {
        @case ('scan') {
          <div class="card card-pad stack">
            <app-scanner [formats]="qrOnly" (scanned)="onScanned($event)" />
            @if (error()) {
              <div class="notice danger" role="alert"><app-icon name="alert" [size]="18" /> {{ error() }}</div>
            }

            <details class="manual">
              <summary>Can't scan? Paste the payment code</summary>
              <div class="stack-sm">
                <textarea class="input" rows="3" placeholder="Paste the code here" [ngModel]="pasted()" (ngModelChange)="pasted.set($event)" aria-label="Payment code"></textarea>
                <button class="btn btn-secondary" [disabled]="!pasted().trim()" (click)="onScanned(pasted())">Use code</button>
              </div>
            </details>
          </div>

          <div class="balance-note card card-pad row">
            <span class="b-icon"><app-icon name="wallet" /></span>
            <div class="grow"><span class="text-muted">Wallet balance</span><strong class="num big">{{ wallet.balance() | currencyFormat }}</strong></div>
          </div>
        }

        @case ('confirm') {
          @if (request(); as r) {
            <div class="card card-pad stack confirm">
              <div class="to"><span class="text-muted">Paying</span><strong>{{ r.sellerName }}</strong></div>
              <div class="amount num">{{ r.amount | currencyFormat }}</div>

              <dl>
                <div><dt>Your balance</dt><dd class="num">{{ wallet.balance() | currencyFormat }}</dd></div>
                <div><dt>After paying</dt><dd class="num" [class.neg]="short()">{{ wallet.balance() - r.amount | currencyFormat }}</dd></div>
              </dl>

              @if (short()) {
                <div class="notice danger" role="alert">
                  <app-icon name="alert" [size]="18" />
                  You need {{ r.amount - wallet.balance() | currencyFormat }} more. Add money in the Wallet tab and scan again.
                </div>
              }

              <div class="row actions">
                <button class="btn btn-secondary grow" (click)="reset()">Cancel</button>
                <button class="btn btn-success btn-lg grow" [disabled]="short() || busy()" (click)="pay()">Pay now</button>
              </div>
            </div>
          }
        }

        @case ('done') {
          <div class="card card-pad stack done">
            <span class="tick"><app-icon name="check" [size]="40" [strokeWidth]="3" /></span>
            <h2>Payment sent</h2>
            @if (request(); as r) {
              <p class="text-muted"><strong class="num">{{ r.amount | currencyFormat }}</strong> paid to {{ r.sellerName }}.</p>
            }
            <p class="text-muted small">Show this screen to the shopkeeper so they can confirm they got it.</p>
            <button class="btn btn-primary btn-lg btn-block" (click)="reset()">Done</button>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .narrow { max-width: 520px; }
    .grow { flex: 1; }
    .balance-note { margin-top: 1rem; }
    .b-icon { width: 44px; height: 44px; display: grid; place-items: center; border-radius: 12px; background: var(--success-soft); color: var(--success); }
    .balance-note .grow { display: flex; flex-direction: column; line-height: 1.3; }
    .big { font-size: 1.25rem; }
    .notice { display: flex; align-items: flex-start; gap: 0.5rem; padding: 0.75rem 0.875rem; border-radius: var(--radius); font-size: 0.875rem; font-weight: 500; }
    .notice.danger { background: var(--danger-soft); color: var(--danger); }
    .manual summary { cursor: pointer; font-size: 0.875rem; font-weight: 600; color: var(--text-2); padding: 0.25rem 0 0.5rem; }
    .confirm { text-align: center; }
    .to { display: flex; flex-direction: column; line-height: 1.3; }
    .to strong { font-size: 1.125rem; }
    .amount { font-size: 2.75rem; font-weight: 800; letter-spacing: -0.03em; color: var(--brand-strong); }
    dl { text-align: left; border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; }
    dl div { display: flex; justify-content: space-between; padding: 0.625rem 0.875rem; }
    dl div + div { border-top: 1px solid var(--border); }
    dt { color: var(--text-3); }
    dd { font-weight: 650; }
    dd.neg { color: var(--danger); }
    .actions { margin-top: 0.25rem; }
    .done { text-align: center; align-items: center; }
    .tick { width: 76px; height: 76px; display: grid; place-items: center; border-radius: 50%; background: var(--success-soft); color: var(--success); animation: pop 0.4s cubic-bezier(0.2, 0.9, 0.3, 1.5); }
    .small { font-size: 0.8125rem; }
    @keyframes pop { from { transform: scale(0.4); opacity: 0; } to { transform: none; opacity: 1; } }
  `]
})
export class PayComponent {
  protected readonly qrOnly = [BarcodeFormat.QR_CODE];

  view = signal<View>('scan');
  request = signal<PaymentRequest | null>(null);
  error = signal('');
  pasted = signal('');
  busy = signal(false);

  constructor(
    public wallet: WalletService,
    private sound: SoundService,
    private game: GameService,
    private toast: ToastService
  ) {}

  short(): boolean {
    const r = this.request();
    return !!r && this.wallet.balance() < r.amount;
  }

  onScanned(raw: string): void {
    const parsed = safeParse<PaymentRequest | null>(raw.trim(), null);
    const problem = parsed ? this.wallet.validatePaymentRequest(parsed) : 'That code is not a payment request.';
    if (problem || !parsed) {
      this.sound.playSound('error');
      this.error.set(problem ?? 'That code is not a payment request.');
      return;
    }
    this.error.set('');
    this.sound.playSound('scan');
    this.request.set(parsed);
    this.view.set('confirm');
  }

  pay(): void {
    const r = this.request();
    if (!r || this.busy()) return;
    this.busy.set(true);
    const ok = this.wallet.processPayment(r);
    this.busy.set(false);
    if (!ok) {
      this.sound.playSound('error');
      this.toast.error('Payment failed', this.wallet.validatePaymentRequest(r) ?? 'Check your balance and try again.');
      return;
    }
    this.sound.playSound('purchase');
    this.game.addExperience(15);
    this.game.addScore(25);
    this.view.set('done');
  }

  reset(): void {
    this.request.set(null);
    this.error.set('');
    this.pasted.set('');
    this.view.set('scan');
  }
}

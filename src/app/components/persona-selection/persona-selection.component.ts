import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { WalletService, BUYER_WELCOME_BONUS } from '../../services/wallet.service';
import { ConfirmService } from '../../services/confirm.service';
import { SoundService } from '../../services/sound.service';
import { CurrencyFormatPipe } from '../../pipes/currency-format.pipe';
import { PersonaType, Persona } from '../../models/wallet.model';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-persona-selection',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IconComponent, CurrencyFormatPipe],
  template: `
    <div class="wrap">
      <div class="panel card">
        <div class="hero">
          <span class="logo"><app-icon name="store" [size]="28" /></span>
          <h1>My Shop</h1>
          <p>Run a pretend shop: stock shelves, serve customers, take payments and learn how money works.</p>
        </div>

        @if (wallet.profiles().length > 0 && !creating()) {
          <section>
            <h2 class="section-title">Continue as</h2>
            <div class="profiles">
              @for (p of wallet.profiles(); track p.id) {
                <div class="profile">
                  <button class="profile-main" (click)="open(p)">
                    <span class="avatar" [class.buyer]="p.type === Type.BUYER">
                      <app-icon [name]="p.type === Type.SELLER ? 'store' : 'user'" [size]="20" />
                    </span>
                    <span class="info">
                      <strong class="truncate">{{ p.type === Type.SELLER ? (p.storeName || p.name) : p.name }}</strong>
                      <span class="meta">
                        {{ p.type === Type.SELLER ? 'Shopkeeper · ' + p.name : 'Shopper' }}
                        · {{ p.wallet.balance | currencyFormat }}
                      </span>
                    </span>
                    <app-icon name="chevron-right" [size]="18" />
                  </button>
                  <button class="icon-del" (click)="remove(p)" [attr.aria-label]="'Delete ' + p.name">
                    <app-icon name="trash" [size]="16" />
                  </button>
                </div>
              }
            </div>
            <button class="btn btn-secondary btn-block" (click)="startCreate()">
              <app-icon name="plus" [size]="18" /> New profile
            </button>
          </section>
        } @else {
          <section>
            @if (wallet.profiles().length > 0) {
              <button class="btn btn-ghost btn-sm back" (click)="back()">
                <app-icon name="arrow-left" [size]="16" /> Back
              </button>
            }
            <h2 class="section-title">Who is playing?</h2>

            <div class="types" role="radiogroup" aria-label="Profile type">
              <button class="type" role="radio" [attr.aria-checked]="type() === Type.SELLER" [class.selected]="type() === Type.SELLER" (click)="type.set(Type.SELLER)">
                <app-icon name="store" [size]="28" />
                <strong>Shopkeeper</strong>
                <span>Own a shop, manage stock and sell to customers.</span>
              </button>
              <button class="type" role="radio" [attr.aria-checked]="type() === Type.BUYER" [class.selected]="type() === Type.BUYER" (click)="type.set(Type.BUYER)">
                <app-icon name="user" [size]="28" />
                <strong>Shopper</strong>
                <span>Start with {{ bonus | currencyFormat }} and pay by scanning QR codes.</span>
              </button>
            </div>

            <form class="form" (ngSubmit)="create()" autocomplete="off">
              <div class="field">
                <label class="label" for="pname">Your name</label>
                <input id="pname" class="input" name="name" [ngModel]="name()" (ngModelChange)="name.set($event)" maxlength="20" placeholder="e.g. Aarav" required />
              </div>
              @if (type() === Type.SELLER) {
                <div class="field">
                  <label class="label" for="sname">Shop name</label>
                  <input id="sname" class="input" name="store" [ngModel]="storeName()" (ngModelChange)="storeName.set($event)" maxlength="30" placeholder="e.g. Corner Bakery" />
                  <span class="hint">Shown on receipts and payment QR codes.</span>
                </div>
              }
              <button class="btn btn-primary btn-lg btn-block" type="submit" [disabled]="!canCreate()">
                Start {{ type() === Type.SELLER ? 'my shop' : 'shopping' }}
                <app-icon name="arrow-right" [size]="18" />
              </button>
            </form>
          </section>
        }
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .wrap {
      min-height: 100dvh; display: grid; place-items: center; padding: 1.25rem;
      background:
        radial-gradient(900px 420px at 15% -10%, var(--brand-soft-2), transparent 60%),
        radial-gradient(700px 380px at 100% 110%, var(--brand-soft), transparent 60%),
        var(--bg);
    }
    .panel { width: 100%; max-width: 480px; padding: 1.75rem; box-shadow: var(--shadow); }
    .hero { text-align: center; margin-bottom: 1.5rem; }
    .logo {
      width: 56px; height: 56px; margin: 0 auto 0.75rem; display: grid; place-items: center;
      border-radius: 16px; background: var(--brand); color: var(--brand-contrast);
    }
    .hero h1 { font-size: 1.75rem; letter-spacing: -0.03em; }
    .hero p { color: var(--text-3); font-size: 0.9375rem; margin-top: 0.25rem; }
    .section-title { font-size: 0.8125rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-3); margin-bottom: 0.75rem; }
    .profiles { display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 1rem; }
    .profile { display: flex; align-items: stretch; gap: 0.375rem; }
    .profile-main {
      flex: 1; min-width: 0; display: flex; align-items: center; gap: 0.75rem; padding: 0.75rem;
      border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface);
      font-family: inherit; text-align: left; cursor: pointer; color: var(--text-3);
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    .profile-main:hover { border-color: var(--brand); box-shadow: var(--ring); }
    .avatar {
      flex: none; width: 42px; height: 42px; display: grid; place-items: center;
      border-radius: 12px; background: var(--brand-soft); color: var(--brand);
    }
    .avatar.buyer { background: var(--success-soft); color: var(--success); }
    .info { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
    .info strong { color: var(--text); font-size: 0.9375rem; }
    .meta { font-size: 0.8125rem; color: var(--text-3); }
    .icon-del {
      flex: none; width: 40px; border: 0; border-radius: var(--radius); background: transparent;
      color: var(--text-3); cursor: pointer;
    }
    .icon-del:hover { background: var(--danger-soft); color: var(--danger); }
    .back { margin: -0.5rem 0 0.5rem -0.5rem; }
    .types { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; margin-bottom: 1.25rem; }
    .type {
      display: flex; flex-direction: column; align-items: flex-start; gap: 0.25rem; padding: 1rem;
      border: 2px solid var(--border); border-radius: var(--radius-lg); background: var(--surface);
      font-family: inherit; text-align: left; color: var(--text-3); cursor: pointer;
      transition: border-color 0.15s, background 0.15s;
    }
    .type strong { color: var(--text); margin-top: 0.25rem; }
    .type span { font-size: 0.8125rem; line-height: 1.4; }
    .type:hover { border-color: var(--border-strong); }
    .type.selected { border-color: var(--brand); background: var(--brand-soft); color: var(--brand); }
    .form { display: flex; flex-direction: column; gap: 1rem; }
    @media (max-width: 440px) { .types { grid-template-columns: 1fr; } .panel { padding: 1.25rem; } }
  `]
})
export class PersonaSelectionComponent {
  protected readonly Type = PersonaType;
  protected readonly bonus = BUYER_WELCOME_BONUS;

  type = signal<PersonaType>(PersonaType.SELLER);
  name = signal('');
  storeName = signal('');
  /** Forced open on first launch (no profiles yet), toggled by "New profile" afterwards. */
  private wantsCreate = signal(false);
  creating = computed(() => this.wantsCreate() || this.wallet.profiles().length === 0);
  canCreate = computed(() => this.name().trim().length > 0);

  constructor(
    public wallet: WalletService,
    private confirm: ConfirmService,
    private sound: SoundService
  ) {}

  startCreate(): void {
    this.name.set('');
    this.storeName.set('');
    this.wantsCreate.set(true);
  }

  back(): void {
    this.wantsCreate.set(false);
  }

  open(p: Persona): void {
    this.sound.playSound('click');
    this.wallet.switchProfile(p.id);
  }

  create(): void {
    if (!this.canCreate()) return;
    this.sound.playSound('success');
    this.wallet.createPersona(this.type(), this.name(), this.storeName());
    this.wantsCreate.set(false);
  }

  async remove(p: Persona): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Delete ${p.name}?`,
      message: 'This profile and its wallet history will be removed from this device. Shop stock and sales are not affected.',
      confirmText: 'Delete',
      tone: 'danger'
    });
    if (ok) this.wallet.deleteProfile(p.id);
  }
}

import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AppMode } from './models/inventory-item.model';
import { PersonaType } from './models/wallet.model';
import { GameService } from './services/game.service';
import { WalletService } from './services/wallet.service';
import { SoundService } from './services/sound.service';
import { ToastService } from './services/toast.service';
import { ConfirmService } from './services/confirm.service';
import { CurrencyFormatPipe } from './pipes/currency-format.pipe';
import { IconComponent } from './shared/icon.component';
import { ConfirmDialogComponent } from './shared/confirm-dialog.component';
import { ToastComponent } from './components/toast/toast.component';
import { PersonaSelectionComponent } from './components/persona-selection/persona-selection.component';
import { SalesComponent } from './components/sales/sales.component';
import { InventoryManagementComponent } from './components/inventory-management/inventory-management.component';
import { WalletComponent } from './components/wallet/wallet.component';
import { ReportsComponent } from './components/reports/reports.component';
import { RewardsComponent } from './components/rewards/rewards.component';
import { SettingsComponent } from './components/settings/settings.component';
import { PayComponent } from './components/pay/pay.component';

interface NavItem {
  mode: AppMode;
  label: string;
  icon: string;
}

const SELLER_NAV: NavItem[] = [
  { mode: AppMode.SALES, label: 'Sell', icon: 'cart' },
  { mode: AppMode.INVENTORY, label: 'Stock', icon: 'package' },
  { mode: AppMode.REPORTS, label: 'Reports', icon: 'chart' },
  { mode: AppMode.WALLET, label: 'Wallet', icon: 'wallet' },
  { mode: AppMode.REWARDS, label: 'Rewards', icon: 'trophy' }
];

const BUYER_NAV: NavItem[] = [
  { mode: AppMode.PAY, label: 'Pay', icon: 'qr' },
  { mode: AppMode.WALLET, label: 'Wallet', icon: 'wallet' },
  { mode: AppMode.REWARDS, label: 'Rewards', icon: 'trophy' }
];

@Component({
  selector: 'app-root',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyFormatPipe, IconComponent, ConfirmDialogComponent, ToastComponent,
    PersonaSelectionComponent, SalesComponent, InventoryManagementComponent, WalletComponent,
    ReportsComponent, RewardsComponent, SettingsComponent, PayComponent
  ],
  template: `
    <app-toast />
    <app-confirm-dialog />

    @if (!wallet.hasPersona()) {
      <app-persona-selection />
    } @else {
      <div class="shell">
        <aside class="sidebar" aria-label="Main navigation">
          <div class="brand">
            <span class="logo"><app-icon name="store" [size]="22" /></span>
            <div class="brand-text">
              <strong class="truncate">{{ title() }}</strong>
              <span>{{ isSeller() ? 'Shopkeeper' : 'Shopper' }} · {{ wallet.persona()?.name }}</span>
            </div>
          </div>

          <nav>
            @for (n of nav(); track n.mode) {
              <button class="nav-item" [class.active]="mode() === n.mode" (click)="go(n.mode)" [attr.aria-current]="mode() === n.mode ? 'page' : null">
                <app-icon [name]="n.icon" [size]="20" />
                <span>{{ n.label }}</span>
              </button>
            }
          </nav>

          <div class="sidebar-foot">
            <button class="nav-item" [class.active]="mode() === AppMode.SETTINGS" (click)="go(AppMode.SETTINGS)">
              <app-icon name="settings" [size]="20" /><span>Settings</span>
            </button>
            <button class="nav-item" (click)="switchProfile()">
              <app-icon name="logout" [size]="20" /><span>Switch profile</span>
            </button>
          </div>
        </aside>

        <div class="main">
          <header class="topbar">
            <div class="mobile-brand">
              <span class="logo sm"><app-icon name="store" [size]="18" /></span>
              <strong class="truncate">{{ title() }}</strong>
            </div>

            <div class="level" [title]="game.experience() + ' / ' + game.experienceToNextLevel() + ' XP'">
              <span class="lvl">Lv {{ game.level() }}</span>
              <div class="progress xp"><span [style.width.%]="game.progressPercentage()"></span></div>
            </div>

            <div class="spacer"></div>

            <span class="pill" title="Daily streak" [class.hot]="game.dailyStreak() > 1">
              <app-icon name="flame" [size]="16" /> {{ game.dailyStreak() }}
            </span>
            <span class="pill coins" title="Coins">
              <app-icon name="coins" [size]="16" /> {{ game.coins() }}
            </span>
            <span class="pill money" title="Wallet balance">
              <app-icon name="wallet" [size]="16" /> {{ wallet.balance() | currencyFormat }}
            </span>

            <button class="icon-btn" (click)="game.toggleSound()" [attr.aria-label]="game.soundEnabled() ? 'Mute sounds' : 'Unmute sounds'" [attr.aria-pressed]="game.soundEnabled()">
              <app-icon [name]="game.soundEnabled() ? 'volume' : 'volume-off'" [size]="20" />
            </button>
            <button class="icon-btn mobile-only" (click)="go(AppMode.SETTINGS)" aria-label="Settings">
              <app-icon name="settings" [size]="20" />
            </button>
          </header>

          <main class="content">
            @switch (mode()) {
              @case (AppMode.SALES) { <app-sales /> }
              @case (AppMode.INVENTORY) { <app-inventory-management /> }
              @case (AppMode.REPORTS) { <app-reports /> }
              @case (AppMode.WALLET) { <app-wallet /> }
              @case (AppMode.REWARDS) { <app-rewards /> }
              @case (AppMode.PAY) { <app-pay /> }
              @case (AppMode.SETTINGS) { <app-settings /> }
            }
          </main>
        </div>

        <nav class="bottom-nav" aria-label="Main navigation">
          @for (n of nav(); track n.mode) {
            <button [class.active]="mode() === n.mode" (click)="go(n.mode)" [attr.aria-current]="mode() === n.mode ? 'page' : null">
              <app-icon [name]="n.icon" [size]="22" />
              <span>{{ n.label }}</span>
            </button>
          }
        </nav>
      </div>
    }

    @if (levelUp(); as lu) {
      <button class="level-banner" (click)="dismissLevelUp()" aria-live="polite">
        <span class="burst" aria-hidden="true">
          @for (i of confetti; track i) { <i [style.--i]="i"></i> }
        </span>
        <span class="level-num">{{ lu.level }}</span>
        <span class="lb-text">
          <strong>Level up!</strong>
          <span>You reached level {{ lu.level }} · +{{ lu.bonusCoins }} bonus coins</span>
        </span>
      </button>
    }
  `,
  styles: [`
    :host { display: block; min-height: 100dvh; }
    .shell { display: grid; grid-template-columns: var(--sidebar-w) minmax(0, 1fr); min-height: 100dvh; }

    /* Sidebar */
    .sidebar {
      position: sticky; top: 0; height: 100dvh;
      display: flex; flex-direction: column; gap: 1rem;
      padding: 1rem 0.75rem;
      background: var(--surface); border-right: 1px solid var(--border);
    }
    .brand { display: flex; align-items: center; gap: 0.75rem; padding: 0.25rem 0.5rem 0.75rem; }
    .logo {
      flex: none; width: 40px; height: 40px; display: grid; place-items: center;
      border-radius: 12px; background: var(--brand); color: var(--brand-contrast);
    }
    .logo.sm { width: 30px; height: 30px; border-radius: 9px; }
    .brand-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
    .brand-text strong { font-size: 0.9375rem; }
    .brand-text span { font-size: 0.75rem; color: var(--text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    nav { display: flex; flex-direction: column; gap: 2px; }
    .sidebar-foot { margin-top: auto; display: flex; flex-direction: column; gap: 2px; border-top: 1px solid var(--border); padding-top: 0.75rem; }
    .nav-item {
      display: flex; align-items: center; gap: 0.75rem; min-height: 44px; padding: 0 0.75rem;
      border: 0; border-radius: var(--radius); background: transparent; color: var(--text-2);
      font-family: inherit; font-size: 0.9375rem; font-weight: 550; text-align: left; cursor: pointer;
      transition: background 0.15s, color 0.15s;
    }
    .nav-item:hover { background: var(--surface-2); color: var(--text); }
    .nav-item.active { background: var(--brand-soft); color: var(--brand-strong); font-weight: 650; }

    /* Top bar */
    .main { min-width: 0; display: flex; flex-direction: column; }
    .topbar {
      position: sticky; top: 0; z-index: 50; height: var(--topbar-h);
      display: flex; align-items: center; gap: 0.625rem; padding: 0 1.25rem;
      background: color-mix(in srgb, var(--surface) 88%, transparent);
      backdrop-filter: saturate(1.4) blur(10px); -webkit-backdrop-filter: saturate(1.4) blur(10px);
      border-bottom: 1px solid var(--border);
    }
    .mobile-brand { display: none; align-items: center; gap: 0.5rem; min-width: 0; }
    .level { display: flex; align-items: center; gap: 0.625rem; width: 190px; }
    .lvl { font-size: 0.8125rem; font-weight: 700; color: var(--brand-strong); white-space: nowrap; }
    .xp { flex: 1; height: 6px; }
    .pill {
      display: inline-flex; align-items: center; gap: 0.375rem; height: 32px; padding: 0 0.75rem;
      border-radius: 999px; background: var(--surface-2); border: 1px solid var(--border);
      font-size: 0.8125rem; font-weight: 650; font-variant-numeric: tabular-nums; white-space: nowrap;
    }
    .pill.coins { color: #92400e; background: #fffbeb; border-color: #fde68a; }
    .pill.money { color: var(--success); background: var(--success-soft); border-color: #a7f3d0; }
    .pill.hot { color: #c2410c; background: #fff7ed; border-color: #fed7aa; }
    .icon-btn {
      flex: none; width: 38px; height: 38px; display: grid; place-items: center;
      border: 0; border-radius: 10px; background: transparent; color: var(--text-2); cursor: pointer;
    }
    .icon-btn:hover { background: var(--surface-2); color: var(--text); }
    .mobile-only { display: none; }

    .content { flex: 1; min-width: 0; }

    /* Bottom nav (phones / small tablets) */
    .bottom-nav { display: none; }

    @media (max-width: 900px) {
      .shell { grid-template-columns: 1fr; }
      .sidebar { display: none; }
      .topbar { padding: 0 0.75rem; gap: 0.375rem; }
      .mobile-brand { display: flex; max-width: 34vw; }
      .level { display: none; }
      .mobile-only { display: grid; }
      .content { padding-bottom: calc(var(--bottomnav-h) + var(--safe-bottom)); }
      .bottom-nav {
        position: fixed; left: 0; right: 0; bottom: 0; z-index: 60;
        display: grid; grid-auto-flow: column; grid-auto-columns: 1fr;
        height: calc(var(--bottomnav-h) + var(--safe-bottom)); padding-bottom: var(--safe-bottom);
        background: var(--surface); border-top: 1px solid var(--border);
      }
      .bottom-nav button {
        display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
        border: 0; background: transparent; color: var(--text-3);
        font-family: inherit; font-size: 0.6875rem; font-weight: 600; cursor: pointer;
      }
      .bottom-nav button.active { color: var(--brand); }
    }
    @media (max-width: 520px) {
      .pill.money { display: none; }
      .mobile-brand strong { display: none; }
    }

    /* Level-up banner (non-blocking) */
    .level-banner {
      position: fixed; z-index: 2500; top: 0.875rem; left: 50%; transform: translateX(-50%);
      display: flex; align-items: center; gap: 0.875rem; padding: 0.625rem 1.25rem 0.625rem 0.625rem;
      border: 0; border-radius: 999px; background: var(--text); color: #fff; text-align: left;
      font-family: inherit; box-shadow: var(--shadow-lg); cursor: pointer;
      animation: dropIn 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.2);
    }
    .lb-text { display: flex; flex-direction: column; line-height: 1.25; font-size: 0.8125rem; color: #cbd5e1; }
    .lb-text strong { color: #fff; font-size: 1rem; }
    .level-num {
      width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%;
      background: var(--accent); color: #0f172a; font-size: 1.375rem; font-weight: 800;
    }
    .burst { position: absolute; left: 1.75rem; top: 50%; pointer-events: none; }
    .burst i {
      position: absolute; width: 7px; height: 12px; border-radius: 2px;
      background: hsl(calc(var(--i) * 31), 85%, 62%);
      animation: confetti 1s ease-out forwards; --a: calc(var(--i) * 30deg);
    }
    @keyframes confetti {
      from { transform: rotate(var(--a)) translateY(0); opacity: 1; }
      to { transform: rotate(var(--a)) translateY(-70px) rotate(240deg); opacity: 0; }
    }
    @keyframes dropIn { from { transform: translate(-50%, -140%); opacity: 0; } to { transform: translateX(-50%); opacity: 1; } }
    @media (max-width: 900px) { .level-banner { top: calc(var(--topbar-h) + 0.5rem); max-width: calc(100vw - 1.5rem); } }
  `]
})
export class AppComponent {
  protected readonly AppMode = AppMode;
  protected readonly confetti = Array.from({ length: 12 }, (_, i) => i);

  readonly game = inject(GameService);
  readonly wallet = inject(WalletService);
  private sound = inject(SoundService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  mode = signal<AppMode>(AppMode.SALES);
  levelUp = signal<{ level: number; bonusCoins: number } | null>(null);

  isSeller = computed(() => this.wallet.persona()?.type === PersonaType.SELLER);
  title = computed(() => (this.isSeller() ? this.wallet.storeName() : this.wallet.persona()?.name ?? ''));
  nav = computed(() => (this.isSeller() ? SELLER_NAV : BUYER_NAV));

  constructor() {
    // Open on the first screen that suits whichever profile just became active
    let lastType: PersonaType | undefined;
    effect(() => {
      const type = this.wallet.persona()?.type;
      untracked(() => {
        if (type && type !== lastType) {
          this.mode.set(type === PersonaType.SELLER ? AppMode.SALES : AppMode.PAY);
        }
        lastType = type;
      });
    });

    // Celebrate progress wherever it happens
    this.game.events$.pipe(takeUntilDestroyed()).subscribe(e => {
      switch (e.type) {
        case 'levelUp':
          this.sound.playSound('levelUp');
          this.levelUp.set({ level: e.level, bonusCoins: e.bonusCoins });
          clearTimeout(this.levelTimer);
          this.levelTimer = setTimeout(() => this.levelUp.set(null), 4500);
          break;
        case 'achievement':
          this.sound.playSound('achievement');
          this.toast.add({
            severity: 'success',
            summary: `${e.achievement.icon} Achievement unlocked`,
            detail: `${e.achievement.name} — +25 coins`,
            life: 5000
          });
          break;
        case 'coins':
          this.sound.playSound('coin');
          this.toast.info(`+${e.amount} coins`, e.reason);
          break;
      }
    });
  }

  private levelTimer: ReturnType<typeof setTimeout> | undefined;

  dismissLevelUp(): void {
    clearTimeout(this.levelTimer);
    this.levelUp.set(null);
  }

  go(mode: AppMode): void {
    this.sound.playSound('click');
    this.mode.set(mode);
    window.scrollTo({ top: 0 });
  }

  async switchProfile(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Switch profile?',
      message: 'Your shop, wallet and progress are saved. You can come back any time.',
      confirmText: 'Switch',
      icon: 'switch'
    });
    if (ok) this.wallet.signOut();
  }
}

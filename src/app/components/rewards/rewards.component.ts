import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GameService } from '../../services/game.service';
import { SoundService } from '../../services/sound.service';
import { ToastService } from '../../services/toast.service';
import { StoreTheme } from '../../models/game.model';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-rewards',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IconComponent],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Rewards</h1>
          <p class="page-subtitle">Earn coins and XP by selling, stocking and playing every day.</p>
        </div>
      </div>

      <section class="card card-pad level">
        <div class="lv-badge">{{ game.level() }}</div>
        <div class="lv-main">
          <div class="lv-row"><strong>Level {{ game.level() }}</strong><span class="text-muted num">{{ game.experience() }} / {{ game.experienceToNextLevel() }} XP</span></div>
          <div class="progress"><span [style.width.%]="game.progressPercentage()"></span></div>
          <div class="lv-stats">
            <span><app-icon name="coins" [size]="15" /> {{ game.coins() }} coins</span>
            <span><app-icon name="flame" [size]="15" /> {{ game.dailyStreak() }} day streak</span>
            <span><app-icon name="star" [size]="15" /> {{ game.score() }} points</span>
          </div>
        </div>
      </section>

      <h2 class="section">Achievements <span class="text-muted">{{ unlockedCount() }}/{{ game.achievements().length }}</span></h2>
      <div class="grid-4 ach">
        @for (a of game.achievements(); track a.id) {
          <article class="card ach-card" [class.locked]="!a.unlocked">
            <span class="ach-icon" aria-hidden="true">{{ a.icon }}</span>
            <strong>{{ a.name }}</strong>
            <span class="text-muted small">{{ a.description }}</span>
            @if (a.unlocked) {
              <span class="badge badge-success"><app-icon name="check" [size]="12" [strokeWidth]="3" /> Unlocked</span>
            } @else {
              <div class="progress"><span [style.width.%]="a.progress / a.maxProgress * 100"></span></div>
              <span class="text-muted small num">{{ a.progress }} / {{ a.maxProgress }}</span>
            }
          </article>
        }
      </div>

      <h2 class="section">Shop themes</h2>
      <div class="grid-3 themes">
        @for (t of game.themes(); track t.id) {
          <article class="card theme" [class.current]="game.currentTheme().id === t.id">
            <div class="swatch" [style.background]="'linear-gradient(135deg,' + t.colors.primary + ',' + t.colors.secondary + ')'">
              <span class="t-emoji">{{ t.icon }}</span>
              <i [style.background]="t.colors.accent"></i>
            </div>
            <div class="t-body">
              <strong class="truncate">{{ t.name }}</strong>
              @if (game.currentTheme().id === t.id) {
                <span class="badge badge-brand">In use</span>
              } @else if (t.unlocked) {
                <button class="btn btn-secondary btn-sm" (click)="apply(t)">Use</button>
              } @else {
                <button class="btn btn-soft btn-sm" [disabled]="game.coins() < t.cost" (click)="buy(t)">
                  <app-icon name="lock" [size]="14" /> {{ t.cost }}
                </button>
              }
            </div>
          </article>
        }

        <article class="card theme create">
          <strong><app-icon name="palette" [size]="18" /> Create your own</strong>
          <div class="pickers">
            <label>Main <input type="color" [ngModel]="primary()" (ngModelChange)="primary.set($event)" aria-label="Main colour" /></label>
            <label>Second <input type="color" [ngModel]="secondary()" (ngModelChange)="secondary.set($event)" aria-label="Second colour" /></label>
            <label>Accent <input type="color" [ngModel]="accent()" (ngModelChange)="accent.set($event)" aria-label="Accent colour" /></label>
          </div>
          <input class="input" maxlength="20" placeholder="Theme name" [ngModel]="themeName()" (ngModelChange)="themeName.set($event)" aria-label="Theme name" />
          <button class="btn btn-primary btn-sm" [disabled]="!themeName().trim()" (click)="create()">Save &amp; use</button>
        </article>
      </div>
    </div>
  `,
  styles: [`
    .level { display: flex; align-items: center; gap: 1.25rem; margin-bottom: 0.5rem; }
    .lv-badge { flex: none; width: 72px; height: 72px; display: grid; place-items: center; border-radius: 50%; background: var(--brand); color: var(--brand-contrast); font-size: 2rem; font-weight: 800; box-shadow: 0 0 0 6px var(--brand-soft-2); }
    .lv-main { flex: 1; display: flex; flex-direction: column; gap: 0.5rem; min-width: 0; }
    .lv-row { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; }
    .lv-stats { display: flex; flex-wrap: wrap; gap: 0.5rem 1.25rem; font-size: 0.875rem; color: var(--text-2); }
    .lv-stats span { display: inline-flex; align-items: center; gap: 0.375rem; }
    .section { margin: 1.75rem 0 0.75rem; font-size: 1.0625rem; }
    .section span { font-weight: 500; font-size: 0.9375rem; margin-left: 0.25rem; }
    .small { font-size: 0.8125rem; }
    .ach-card { display: flex; flex-direction: column; align-items: flex-start; gap: 0.375rem; padding: 1rem; }
    .ach-card .progress { width: 100%; height: 6px; }
    .ach-icon { font-size: 1.875rem; line-height: 1.2; }
    .ach-card.locked .ach-icon { filter: grayscale(1); opacity: 0.55; }
    .theme { overflow: hidden; display: flex; flex-direction: column; }
    .theme.current { border-color: var(--brand); box-shadow: var(--ring); }
    .swatch { position: relative; height: 84px; display: grid; place-items: center; }
    .t-emoji { font-size: 2rem; }
    .swatch i { position: absolute; right: 0.625rem; bottom: 0.625rem; width: 18px; height: 18px; border-radius: 50%; border: 2px solid #fff; }
    .t-body { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.75rem; }
    .create { padding: 1rem; gap: 0.75rem; justify-content: center; border-style: dashed; }
    .create strong { display: inline-flex; align-items: center; gap: 0.375rem; }
    .pickers { display: flex; gap: 0.75rem; }
    .pickers label { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.75rem; font-weight: 600; color: var(--text-3); }
    .pickers input[type='color'] { width: 44px; height: 36px; padding: 0; border: 1px solid var(--border-strong); border-radius: 10px; background: none; cursor: pointer; }
    @media (max-width: 560px) { .level { flex-direction: column; text-align: center; } .lv-stats { justify-content: center; } .lv-row { flex-direction: column; } }
  `]
})
export class RewardsComponent {
  primary = signal('#0d9488');
  secondary = signal('#14b8a6');
  accent = signal('#f59e0b');
  themeName = signal('');

  constructor(
    public game: GameService,
    private sound: SoundService,
    private toast: ToastService
  ) {}

  unlockedCount(): number {
    return this.game.achievements().filter(a => a.unlocked).length;
  }

  apply(t: StoreTheme): void {
    this.sound.playSound('click');
    this.game.setTheme(t.id);
  }

  buy(t: StoreTheme): void {
    if (this.game.unlockTheme(t.id)) {
      this.sound.playSound('purchase');
      this.game.setTheme(t.id);
      this.toast.success('Theme unlocked', `${t.name} is now your shop style.`);
    } else {
      this.sound.playSound('error');
      this.toast.warn('Not enough coins', `You need ${t.cost} coins for ${t.name}.`);
    }
  }

  create(): void {
    const name = this.themeName().trim();
    if (!name) return;
    this.game.addCustomTheme({
      id: `custom_${Date.now().toString(36)}`,
      name,
      icon: '🎨',
      unlocked: true,
      cost: 0,
      colors: { primary: this.primary(), secondary: this.secondary(), accent: this.accent() }
    });
    this.themeName.set('');
    this.sound.playSound('success');
    this.toast.success('Theme created', name);
  }
}

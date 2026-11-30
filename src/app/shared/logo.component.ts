import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * The My Shop mark: a shopping bag with a "paid" tick on a rounded tile.
 * The tile follows the player's store theme (--brand / --accent), so the logo
 * recolours when a new theme is chosen.
 */
@Component({
  selector: 'app-logo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 512 512" [attr.width]="size" [attr.height]="size" role="img" aria-label="My Shop">
      <path d="M192 206C192 118 320 118 320 206" fill="none" stroke="#fff" stroke-width="22" stroke-linecap="round" />
      <path d="M158 188h196a24 24 0 0 1 24 22l24 176a36 36 0 0 1-36 40H146a36 36 0 0 1-36-40l24-176a24 24 0 0 1 24-22z" fill="#fff" />
      <circle cx="256" cy="312" r="58" class="coin" />
      <path d="M229 312l20 20 36-42" fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  `,
  styles: [`
    :host {
      display: inline-grid;
      place-items: center;
      flex: none;
      line-height: 0;
      border-radius: 23%;
      background:
        radial-gradient(120% 120% at 15% 8%, rgba(255, 255, 255, 0.28), transparent 55%),
        linear-gradient(135deg, var(--brand), var(--brand-strong));
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.18), inset 0 0 0 1px rgba(255, 255, 255, 0.12);
    }
    svg { display: block; }
    .coin { fill: var(--accent); }
  `]
})
export class LogoComponent {
  @Input() size: number | string = 40;
}

import { ChangeDetectionStrategy, Component, HostListener } from '@angular/core';
import { ConfirmService } from '../services/confirm.service';
import { IconComponent } from './icon.component';

/** Renders ConfirmService requests. Mount once, in the app shell. */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (confirm.current(); as c) {
      <div class="modal-overlay" style="z-index: 2000" (click)="confirm.answer(false)">
        <div
          class="modal-content modal-sm"
          role="alertdialog"
          aria-modal="true"
          [attr.aria-label]="c.title"
          (click)="$event.stopPropagation()"
        >
          <div class="body">
            <div class="badge-icon" [class.danger]="c.tone === 'danger'">
              <app-icon [name]="c.icon || (c.tone === 'danger' ? 'alert' : 'info')" [size]="26" />
            </div>
            <h2>{{ c.title }}</h2>
            @if (c.message) {
              <p>{{ c.message }}</p>
            }
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" (click)="confirm.answer(false)" [attr.autofocus]="c.tone === 'danger' ? '' : null">
              {{ c.cancelText || 'Cancel' }}
            </button>
            <button
              class="btn"
              [class.btn-danger]="c.tone === 'danger'"
              [class.btn-primary]="c.tone !== 'danger'"
              (click)="confirm.answer(true)"
            >
              {{ c.confirmText || 'Confirm' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .body { padding: 1.75rem 1.5rem 1.25rem; text-align: center; }
    .badge-icon {
      width: 52px; height: 52px; margin: 0 auto 0.875rem;
      display: grid; place-items: center; border-radius: 16px;
      background: var(--brand-soft); color: var(--brand);
    }
    .badge-icon.danger { background: var(--danger-soft); color: var(--danger); }
    h2 { margin-bottom: 0.375rem; }
    p { color: var(--text-2); font-size: 0.9375rem; }
    .modal-footer { justify-content: center; }
  `]
})
export class ConfirmDialogComponent {
  constructor(public confirm: ConfirmService) {}

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.confirm.current()) {
      this.confirm.answer(false);
    }
  }
}

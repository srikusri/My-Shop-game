import { Component, ChangeDetectionStrategy } from '@angular/core';
import { ToastService, ToastSeverity } from '../../services/toast.service';
import { IconComponent } from '../../shared/icon.component';

const ICONS: Record<ToastSeverity, string> = {
  success: 'check',
  info: 'info',
  warn: 'alert',
  error: 'alert'
};

/** Global notifications. Mounted once in the app shell. */
@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="toast-container" role="status" aria-live="polite">
      @for (toast of toastService.getToasts(); track toast.id) {
        <div class="toast {{ toast.severity }}" (click)="toastService.remove(toast.id)">
          <span class="icon"><app-icon [name]="icon(toast.severity)" [size]="18" [strokeWidth]="2.5" /></span>
          <div class="content">
            <strong>{{ toast.summary }}</strong>
            @if (toast.detail) {
              <p>{{ toast.detail }}</p>
            }
          </div>
          <button class="close" aria-label="Dismiss" (click)="toastService.remove(toast.id); $event.stopPropagation()">
            <app-icon name="x" [size]="16" />
          </button>
        </div>
      }
    </div>
  `,
  styles: [`
    .toast-container {
      position: fixed;
      top: 1rem;
      right: 1rem;
      z-index: 3000;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      width: min(380px, calc(100vw - 2rem));
      pointer-events: none;
    }
    .toast {
      pointer-events: auto;
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
      padding: 0.75rem 0.75rem 0.75rem 0.875rem;
      background: var(--surface);
      border: 1px solid var(--border);
      border-left: 4px solid var(--text-3);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
      cursor: pointer;
      animation: slideIn 0.25s cubic-bezier(0.2, 0.9, 0.3, 1);
    }
    .icon {
      flex: none;
      width: 28px;
      height: 28px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: var(--surface-2);
      color: var(--text-2);
    }
    .content { flex: 1; min-width: 0; }
    strong { display: block; font-size: 0.9375rem; line-height: 1.3; }
    p { margin: 0.125rem 0 0; font-size: 0.8125rem; color: var(--text-2); }
    .close {
      flex: none;
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--text-3);
      cursor: pointer;
    }
    .close:hover { background: var(--surface-2); color: var(--text); }

    .success { border-left-color: var(--success-solid); }
    .success .icon { background: var(--success-soft); color: var(--success); }
    .error { border-left-color: var(--danger-solid); }
    .error .icon { background: var(--danger-soft); color: var(--danger); }
    .warn { border-left-color: #f59e0b; }
    .warn .icon { background: var(--warn-soft); color: var(--warn); }
    .info { border-left-color: #0ea5e9; }
    .info .icon { background: var(--info-soft); color: var(--info); }

    @keyframes slideIn {
      from { opacity: 0; transform: translateX(16px); }
      to { opacity: 1; transform: none; }
    }

    @media (max-width: 900px) {
      .toast-container {
        top: auto;
        right: 0.75rem;
        left: 0.75rem;
        width: auto;
        bottom: calc(var(--bottomnav-h) + var(--safe-bottom) + 0.75rem);
      }
      .toast { animation-name: slideUpIn; }
      @keyframes slideUpIn {
        from { opacity: 0; transform: translateY(12px); }
        to { opacity: 1; transform: none; }
      }
    }
  `]
})
export class ToastComponent {
  constructor(public toastService: ToastService) {}

  icon(severity: ToastSeverity): string {
    return ICONS[severity];
  }
}

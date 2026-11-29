import { Injectable, signal } from '@angular/core';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  /** "danger" renders the confirm button in red. */
  tone?: 'primary' | 'danger';
  /** Name of an <app-icon>. */
  icon?: string;
}

export interface ConfirmState extends ConfirmOptions {
  resolve: (confirmed: boolean) => void;
}

/**
 * Promise-based replacement for window.confirm(), rendered by <app-confirm-dialog>
 * (mounted once in the app shell).
 *
 *   if (await this.confirm.ask({ title: 'Delete item?', tone: 'danger' })) { ... }
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private state = signal<ConfirmState | null>(null);
  readonly current = this.state.asReadonly();

  ask(options: ConfirmOptions): Promise<boolean> {
    // A new request replaces (and cancels) any dialog still open
    this.state()?.resolve(false);
    return new Promise<boolean>(resolve => {
      this.state.set({ ...options, resolve });
    });
  }

  answer(confirmed: boolean): void {
    const current = this.state();
    if (!current) return;
    this.state.set(null);
    current.resolve(confirmed);
  }
}

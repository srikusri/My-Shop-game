import { Injectable, signal } from '@angular/core';

export type ToastSeverity = 'success' | 'info' | 'warn' | 'error';

export interface Toast {
  id: number;
  severity: ToastSeverity;
  summary: string;
  detail: string;
  life?: number;
}

const MAX_VISIBLE = 4;

@Injectable({
  providedIn: 'root'
})
export class ToastService {
  private toasts = signal<Toast[]>([]);
  private nextId = 1;
  private timers = new Map<number, ReturnType<typeof setTimeout>>();

  getToasts = this.toasts.asReadonly();

  add(toast: Omit<Toast, 'id'>): void {
    // Skip an identical toast that is already on screen (e.g. repeated scans)
    if (this.toasts().some(t => t.summary === toast.summary && t.detail === toast.detail)) {
      return;
    }

    const newToast: Toast = {
      ...toast,
      id: this.nextId++,
      life: toast.life || 3500
    };

    this.toasts.update(list => [...list, newToast].slice(-MAX_VISIBLE));
    this.timers.set(newToast.id, setTimeout(() => this.remove(newToast.id), newToast.life));
  }

  success(summary: string, detail = ''): void {
    this.add({ severity: 'success', summary, detail });
  }

  info(summary: string, detail = ''): void {
    this.add({ severity: 'info', summary, detail });
  }

  warn(summary: string, detail = ''): void {
    this.add({ severity: 'warn', summary, detail });
  }

  error(summary: string, detail = ''): void {
    this.add({ severity: 'error', summary, detail, life: 5000 });
  }

  remove(id: number): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    this.toasts.update(list => list.filter(t => t.id !== id));
  }

  clear(): void {
    this.timers.forEach(t => clearTimeout(t));
    this.timers.clear();
    this.toasts.set([]);
  }
}

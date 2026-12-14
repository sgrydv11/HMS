import { Component, Injectable, inject, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class Toasts {
  private nextId = 0;
  private readonly entries = signal<{ id: number; message: string; error: boolean }[]>([]);
  readonly messages = this.entries.asReadonly();

  show(message: string, error = false) {
    const id = ++this.nextId;
    this.entries.update(entries => [...entries.slice(-3), { id, message, error }]);
    window.setTimeout(() => this.dismiss(id), error ? 8500 : 5200);
  }

  dismiss(id: number) { this.entries.update(entries => entries.filter(entry => entry.id !== id)); }
}

@Component({ selector: 'hms-toasts', template: `
  <div class="toast-stack" aria-label="Notifications">
    @for (toast of toasts.messages(); track toast.id) {
      <div class="toast" [class.toast-error]="toast.error">
        <span [attr.role]="toast.error ? 'alert' : 'status'">{{ toast.message }}</span>
        <button type="button" aria-label="Dismiss notification" (click)="toasts.dismiss(toast.id)">×</button>
      </div>
    }
  </div>` })
export class ToastOutlet { readonly toasts = inject(Toasts); }

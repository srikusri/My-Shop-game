import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { ZXingScannerModule } from '@zxing/ngx-scanner';
import { BarcodeFormat } from '@zxing/library';
import { IconComponent } from './icon.component';

/**
 * Camera scanner with the states a real app needs: asking for permission,
 * permission denied, no camera, switch camera and torch. Emits each distinct
 * code once (repeat reads of the same code within `cooldownMs` are ignored).
 */
@Component({
  selector: 'app-scanner',
  standalone: true,
  imports: [ZXingScannerModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="scanner" [class.compact]="compact">
      @if (state() === 'denied') {
        <div class="message">
          <app-icon name="camera" [size]="32" />
          <strong>Camera access is blocked</strong>
          <span>Allow camera access in your browser's site settings, then try again. You can still type the code instead.</span>
          <button class="btn btn-secondary btn-sm" (click)="retry()">Try again</button>
        </div>
      } @else if (state() === 'none') {
        <div class="message">
          <app-icon name="camera" [size]="32" />
          <strong>No camera found</strong>
          <span>Connect a camera, or type the code instead.</span>
        </div>
      } @else {
        <zxing-scanner
          [enable]="active"
          [formats]="formats"
          [device]="device()"
          [torch]="torchOn()"
          [tryHarder]="true"
          (camerasFound)="onCameras($event)"
          (camerasNotFound)="state.set('none')"
          (permissionResponse)="onPermission($event)"
          (torchCompatible)="torchSupported.set($event)"
          (scanSuccess)="onScan($event)"
        ></zxing-scanner>
        <div class="frame" aria-hidden="true">
          <span class="corner tl"></span><span class="corner tr"></span>
          <span class="corner bl"></span><span class="corner br"></span>
          <span class="line"></span>
        </div>
        @if (state() === 'asking') {
          <div class="overlay">Waiting for camera permission…</div>
        }
        <div class="controls">
          @if (cameras().length > 1) {
            <button class="ctl" type="button" (click)="nextCamera()" aria-label="Switch camera">
              <app-icon name="switch" [size]="18" />
            </button>
          }
          @if (torchSupported()) {
            <button class="ctl" type="button" [class.on]="torchOn()" (click)="torchOn.set(!torchOn())" aria-label="Toggle flashlight">
              <app-icon name="star" [size]="18" />
            </button>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .scanner {
      position: relative;
      aspect-ratio: 4 / 3;
      max-height: 360px;
      width: 100%;
      overflow: hidden;
      border-radius: var(--radius-lg);
      background: #0b1220;
    }
    .scanner.compact { aspect-ratio: 16 / 9; max-height: 220px; }
    zxing-scanner { display: block; width: 100%; height: 100%; }
    :host ::ng-deep zxing-scanner video { width: 100%; height: 100%; object-fit: cover; }
    .frame { position: absolute; inset: 14% 12%; pointer-events: none; }
    .corner { position: absolute; width: 26px; height: 26px; border: 3px solid #fff; opacity: 0.9; }
    .tl { top: 0; left: 0; border-right: 0; border-bottom: 0; border-top-left-radius: 8px; }
    .tr { top: 0; right: 0; border-left: 0; border-bottom: 0; border-top-right-radius: 8px; }
    .bl { bottom: 0; left: 0; border-right: 0; border-top: 0; border-bottom-left-radius: 8px; }
    .br { bottom: 0; right: 0; border-left: 0; border-top: 0; border-bottom-right-radius: 8px; }
    .line {
      position: absolute; left: 6%; right: 6%; height: 2px; top: 50%;
      background: var(--accent); box-shadow: 0 0 10px var(--accent);
      animation: sweep 2.2s ease-in-out infinite alternate;
    }
    @keyframes sweep { from { top: 10%; } to { top: 90%; } }
    .overlay {
      position: absolute; inset: 0; display: grid; place-items: center;
      background: rgba(11, 18, 32, 0.7); color: #fff; font-size: 0.9375rem;
    }
    .message {
      position: absolute; inset: 0; display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 0.5rem; padding: 1.5rem;
      text-align: center; color: #cbd5e1; font-size: 0.875rem;
    }
    .message strong { color: #fff; font-size: 1rem; }
    .controls { position: absolute; right: 0.5rem; bottom: 0.5rem; display: flex; gap: 0.5rem; }
    .ctl {
      width: 38px; height: 38px; display: grid; place-items: center; border: 0;
      border-radius: 50%; background: rgba(15, 23, 42, 0.7); color: #fff; cursor: pointer;
    }
    .ctl.on { background: var(--accent); color: #0f172a; }
    @media (prefers-reduced-motion: reduce) { .line { animation: none; } }
  `]
})
export class ScannerComponent {
  /** Pause the camera (e.g. while a dialog is open). */
  @Input() active = true;
  @Input() compact = false;
  @Input() formats: BarcodeFormat[] = [
    BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
    BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.QR_CODE
  ];
  @Input() cooldownMs = 1500;
  @Output() scanned = new EventEmitter<string>();

  state = signal<'asking' | 'ready' | 'denied' | 'none'>('asking');
  cameras = signal<MediaDeviceInfo[]>([]);
  device = signal<MediaDeviceInfo | undefined>(undefined);
  torchOn = signal(false);
  torchSupported = signal(false);

  private lastCode = '';
  private lastAt = 0;

  onCameras(list: MediaDeviceInfo[]): void {
    this.cameras.set(list);
    // Prefer the rear camera on phones
    const rear = list.find(d => /back|rear|environment/i.test(d.label));
    const next = rear ?? list[0];
    if (next && next.deviceId !== this.device()?.deviceId) this.device.set(next);
  }

  onPermission(granted: boolean): void {
    this.state.set(granted ? 'ready' : 'denied');
  }

  nextCamera(): void {
    const list = this.cameras();
    if (list.length < 2) return;
    const i = list.findIndex(d => d.deviceId === this.device()?.deviceId);
    this.device.set(list[(i + 1) % list.length]);
  }

  retry(): void {
    this.state.set('asking');
    this.device.set(undefined);
    // Re-create the underlying scanner by toggling the state
    setTimeout(() => this.state.set('asking'));
  }

  onScan(code: string): void {
    const now = Date.now();
    if (code === this.lastCode && now - this.lastAt < this.cooldownMs) return;
    this.lastCode = code;
    this.lastAt = now;
    this.scanned.emit(code);
  }
}

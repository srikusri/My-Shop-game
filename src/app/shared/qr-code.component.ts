import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, OnChanges, ViewChild } from '@angular/core';
import * as QRCode from 'qrcode';

/** Renders `value` as a QR code on a canvas. */
@Component({
  selector: 'app-qr-code',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas [attr.aria-label]="label" role="img"></canvas>`,
  styles: [`
    :host { display: inline-block; line-height: 0; }
    canvas { border-radius: 12px; background: #fff; max-width: 100%; height: auto !important; }
  `]
})
export class QrCodeComponent implements AfterViewInit, OnChanges {
  @Input({ required: true }) value = '';
  @Input() size = 240;
  @Input() label = 'QR code';
  @ViewChild('canvas') canvas?: ElementRef<HTMLCanvasElement>;

  ngAfterViewInit(): void {
    this.draw();
  }

  ngOnChanges(): void {
    this.draw();
  }

  private draw(): void {
    const el = this.canvas?.nativeElement;
    if (!el || !this.value) return;
    QRCode.toCanvas(el, this.value, {
      width: this.size,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' }
    }).catch(err => console.warn('QR generation failed', err));
  }
}

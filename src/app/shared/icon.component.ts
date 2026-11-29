import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/** Path for a circle, so every icon can be a plain list of `d` strings. */
const c = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

/**
 * Minimal stroke icon set (24x24 grid, 2px stroke) so the UI does not have to
 * rely on emoji for navigation and actions.
 */
const ICONS: Record<string, string[]> = {
  package: ['M21 8l-9-5-9 5v8l9 5 9-5V8z', 'M3 8l9 5 9-5', 'M12 13v8'],
  cart: ['M3 4h2l2.4 10.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6', c(9.5, 20, 1.4), c(17.5, 20, 1.4)],
  wallet: [
    'M3 7a2 2 0 0 1 2-2h13v4',
    'M3 7v11a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z',
    'M17 14.5h.01'
  ],
  chart: ['M4 20V10', 'M10 20V4', 'M16 20v-7', 'M22 20H2'],
  trend: ['M3 17l6-6 4 4 8-8', 'M15 7h6v6'],
  trophy: ['M8 21h8', 'M12 17v4', 'M7 4h10v5a5 5 0 0 1-10 0V4z', 'M7 6H4v1a3 3 0 0 0 3 3', 'M17 6h3v1a3 3 0 0 1-3 3'],
  settings: [
    'M4 6h8', 'M16 6h4', 'M4 12h2', 'M10 12h10', 'M4 18h10', 'M18 18h2',
    c(14, 6, 2), c(8, 12, 2), c(16, 18, 2)
  ],
  scan: [
    'M4 8V6a2 2 0 0 1 2-2h2', 'M16 4h2a2 2 0 0 1 2 2v2', 'M20 16v2a2 2 0 0 1-2 2h-2',
    'M8 20H6a2 2 0 0 1-2-2v-2', 'M7 12h10'
  ],
  search: [c(11, 11, 7), 'M21 21l-4.3-4.3'],
  plus: ['M12 5v14', 'M5 12h14'],
  minus: ['M5 12h14'],
  x: ['M6 6l12 12', 'M18 6L6 18'],
  check: ['M5 13l4 4L19 7'],
  trash: ['M4 7h16', 'M10 11v6', 'M14 11v6', 'M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13', 'M9 7V4h6v3'],
  volume: ['M11 5L6 9H3v6h3l5 4V5z', 'M15.5 8.5a5 5 0 0 1 0 7', 'M18.5 5.5a9 9 0 0 1 0 13'],
  'volume-off': ['M11 5L6 9H3v6h3l5 4V5z', 'M22 9l-6 6', 'M16 9l6 6'],
  receipt: ['M6 3h12v18l-3-2-3 2-3-2-3 2V3z', 'M9 8h6', 'M9 12h6'],
  user: [c(12, 8, 4), 'M4 21a8 8 0 0 1 16 0'],
  users: [c(9, 8, 3.5), 'M2.5 20a6.5 6.5 0 0 1 13 0', 'M16 4.5a3.5 3.5 0 0 1 0 7', 'M18.5 14a6.5 6.5 0 0 1 3 6'],
  store: [
    'M4 9l1.5-5h13L20 9',
    'M4 9a2.5 2.5 0 0 0 4 2 2.5 2.5 0 0 0 4 0 2.5 2.5 0 0 0 4 0 2.5 2.5 0 0 0 4-2',
    'M5 12v8h14v-8', 'M10 20v-4h4v4'
  ],
  coins: [c(12, 12, 9), 'M14.5 9.5H10a1.5 1.5 0 0 0 0 3h4a1.5 1.5 0 0 1 0 3H9.5', 'M12 7v1.5', 'M12 15.5V17'],
  flame: ['M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z'],
  star: ['M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z'],
  camera: ['M4 8h3l2-3h6l2 3h3v11H4V8z', c(12, 13.5, 3.5)],
  keyboard: ['M3 6h18v12H3z', 'M7 10h.01', 'M11 10h.01', 'M15 10h.01', 'M19 10h.01', 'M8 14h8'],
  cash: ['M2 6h20v12H2z', c(12, 12, 2.5), 'M6 12h.01', 'M18 12h.01'],
  qr: [
    'M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z',
    'M14 14h2v2h-2z', 'M18 14h2v2', 'M14 18h2v2', 'M18 18h2v2'
  ],
  printer: ['M6 9V3h12v6', 'M6 18H4v-7h16v7h-2', 'M8 14h8v7H8z'],
  tag: ['M3 12V4h8l10 10-8 8L3 12z', 'M7.5 7.5h.01'],
  alert: ['M12 3l10 18H2L12 3z', 'M12 10v4', 'M12 17.5h.01'],
  switch: ['M17 3l4 4-4 4', 'M3 7h18', 'M7 21l-4-4 4-4', 'M21 17H3'],
  edit: ['M4 20h4L19 9l-4-4L4 16v4z', 'M13.5 6.5l4 4'],
  clock: [c(12, 12, 9), 'M12 7v5l3 2'],
  home: ['M3 11l9-8 9 8', 'M5 9.5V20h5v-6h4v6h5V9.5'],
  barcode: ['M4 5v14', 'M7 5v14', 'M10 5v14', 'M13 5v14', 'M16 5v14', 'M20 5v14'],
  'arrow-left': ['M19 12H5', 'M11 6l-6 6 6 6'],
  'arrow-right': ['M5 12h14', 'M13 6l6 6-6 6'],
  'chevron-down': ['M6 9l6 6 6-6'],
  'chevron-right': ['M9 6l6 6-6 6'],
  wand: ['M5 19L15 9', 'M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2z', 'M19 12l.7 1.3L21 14l-1.3.7L19 16l-.7-1.3L17 14l1.3-.7L19 12z'],
  palette: [
    'M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.3A3.7 3.7 0 0 0 21 8.7C21 5.4 17 3 12 3z',
    'M7.5 11h.01', 'M10 7.5h.01', 'M15 7.5h.01'
  ],
  info: [c(12, 12, 9), 'M12 11v5', 'M12 8h.01'],
  lock: ['M6 11h12v10H6z', 'M8 11V7a4 4 0 0 1 8 0v4'],
  gift: [
    'M20 12v9H4v-9', 'M2 7h20v5H2z', 'M12 21V7',
    'M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7z', 'M12 7h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7z'
  ],
  layers: ['M12 3l9 5-9 5-9-5 9-5z', 'M3 12l9 5 9-5', 'M3 16.5l9 5 9-5'],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
  more: ['M12 6h.01', 'M12 12h.01', 'M12 18h.01']
};

@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.width]="size"
      [attr.height]="size"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      [attr.stroke-width]="strokeWidth"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      @for (d of paths; track $index) {
        <path [attr.d]="d" />
      }
    </svg>
  `,
  styles: [`:host { display: inline-flex; flex: none; line-height: 0; }`]
})
export class IconComponent {
  @Input({ required: true }) name = '';
  @Input() size: number | string = 20;
  @Input() strokeWidth: number | string = 2;

  get paths(): string[] {
    return ICONS[this.name] ?? [];
  }
}

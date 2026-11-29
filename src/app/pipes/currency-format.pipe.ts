import { Pipe, PipeTransform } from '@angular/core';
import { CurrencyService } from '../services/currency.service';

@Pipe({
  name: 'currencyFormat',
  standalone: true,
  pure: false // Update when currency changes
})
export class CurrencyFormatPipe implements PipeTransform {
  constructor(private currencyService: CurrencyService) {}

  transform(value: number | null | undefined, decimals?: number): string {
    return this.currencyService.format(value ?? 0, decimals);
  }
}

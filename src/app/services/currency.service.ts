import { Injectable, signal, computed } from '@angular/core';
import { Currency, AVAILABLE_CURRENCIES } from '../models/currency.model';
import { StorageService } from './storage.service';

@Injectable({
  providedIn: 'root'
})
export class CurrencyService {
  private readonly CURRENCY_KEY = 'kids_currency';

  private currencySignal = signal<Currency>(this.getDefaultCurrency());

  currency = this.currencySignal.asReadonly();
  currencySymbol = computed(() => this.currencySignal().symbol);
  currencyCode = computed(() => this.currencySignal().code);
  availableCurrencies = AVAILABLE_CURRENCIES;

  constructor(private storage: StorageService) {
    this.loadCurrency();
  }

  private getDefaultCurrency(): Currency {
    // Default to INR
    return AVAILABLE_CURRENCIES.find(c => c.code === 'INR') || AVAILABLE_CURRENCIES[0];
  }

  private loadCurrency(): void {
    const code = this.storage.getItem(this.CURRENCY_KEY);
    const currency = AVAILABLE_CURRENCIES.find(c => c.code === code);
    if (currency) {
      this.currencySignal.set(currency);
    }
  }

  setCurrency(currencyCode: string): void {
    const currency = AVAILABLE_CURRENCIES.find(c => c.code === currencyCode);
    if (currency) {
      this.currencySignal.set(currency);
      this.storage.setItem(this.CURRENCY_KEY, currency.code);
    }
  }

  /**
   * Format an amount with the current currency, with thousands separators.
   * @param amount  The numeric amount to format
   * @param decimals Decimal places (defaults to the currency's own, usually 2)
   */
  format(amount: number, decimals?: number): string {
    const currency = this.currencySignal();
    const digits = decimals ?? currency.decimals ?? 2;
    const safe = Number.isFinite(amount) ? amount : 0;
    const formatted = safe.toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
    return currency.position === 'before'
      ? `${currency.symbol}${formatted}`
      : `${formatted} ${currency.symbol}`;
  }

  getSymbol(): string {
    return this.currencySignal().symbol;
  }

  getCurrentCurrency(): Currency {
    return this.currencySignal();
  }
}

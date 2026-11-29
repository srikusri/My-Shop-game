import { Injectable, signal, computed } from '@angular/core';
import { Persona, PersonaType, WalletTransaction, PaymentRequest } from '../models/wallet.model';
import { StorageService } from './storage.service';
import { isPositiveAmount, roundMoney } from '../shared/money';
import { newId } from '../shared/safe-json';

const PROFILES_KEY = 'kids_wallet_profiles';
const ACTIVE_KEY = 'kids_wallet_active';
const LEGACY_PERSONA_KEY = 'kids_wallet_persona';
const LEGACY_STORE_NAME_KEY = 'kids_store_name';
const PAYMENT_REQUEST_KEY = 'kids_payment_request';
const PAID_REQUESTS_KEY = 'kids_paid_requests';

export const BUYER_WELCOME_BONUS = 100;
const MAX_TRANSACTIONS = 200;
const MAX_REMEMBERED_PAYMENTS = 100;

export type ManualPaymentMethod = 'upi' | 'cash';

@Injectable({
  providedIn: 'root'
})
export class WalletService {
  private profilesSignal = signal<Persona[]>([]);
  private activeIdSignal = signal<string | null>(null);

  /** Every profile saved on this device (switching profile never deletes one). */
  profiles = this.profilesSignal.asReadonly();
  persona = computed<Persona | null>(
    () => this.profilesSignal().find(p => p.id === this.activeIdSignal()) ?? null
  );
  hasPersona = computed(() => this.persona() !== null);
  balance = computed(() => this.persona()?.wallet.balance ?? 0);
  transactions = computed(() => this.persona()?.wallet.transactions ?? []);
  storeName = computed(() => {
    const p = this.persona();
    return p?.storeName || (p ? `${p.name}'s Shop` : 'My Shop');
  });

  constructor(private storage: StorageService) {
    this.loadProfiles();
  }

  // ---------------------------------------------------------------------------
  // Persistence
  // ---------------------------------------------------------------------------

  private loadProfiles(): void {
    let profiles = this.storage.getJson<any[]>(PROFILES_KEY, []);
    if (!Array.isArray(profiles)) profiles = [];

    // Migrate the single-persona format used by earlier versions
    const legacy = this.storage.getJson<any | null>(LEGACY_PERSONA_KEY, null);
    if (legacy?.id && !profiles.some(p => p?.id === legacy.id)) {
      if (legacy.type === PersonaType.SELLER && !legacy.storeName) {
        legacy.storeName = this.storage.getItem(LEGACY_STORE_NAME_KEY) || undefined;
      }
      profiles.push(legacy);
      this.storage.setItem(ACTIVE_KEY, legacy.id);
    }
    this.storage.removeItem(LEGACY_PERSONA_KEY);

    const revived: Persona[] = profiles
      .filter(p => p?.id && p?.wallet && Object.values(PersonaType).includes(p.type))
      .map(p => ({
        ...p,
        createdAt: new Date(p.createdAt),
        wallet: {
          balance: roundMoney(Number(p.wallet.balance) || 0),
          transactions: (Array.isArray(p.wallet.transactions) ? p.wallet.transactions : []).map((t: any) => ({
            ...t,
            timestamp: new Date(t.timestamp)
          }))
        }
      }));

    this.profilesSignal.set(revived);
    const activeId = this.storage.getItem(ACTIVE_KEY);
    this.activeIdSignal.set(revived.some(p => p.id === activeId) ? activeId : null);
    this.save();
  }

  private save(): void {
    this.storage.setJson(PROFILES_KEY, this.profilesSignal());
    const active = this.activeIdSignal();
    if (active) {
      this.storage.setItem(ACTIVE_KEY, active);
    } else {
      this.storage.removeItem(ACTIVE_KEY);
    }
  }

  /** Immutably update the active profile and persist. */
  private updateActive(fn: (persona: Persona) => Persona): boolean {
    const id = this.activeIdSignal();
    if (!id) return false;
    this.profilesSignal.update(list => list.map(p => (p.id === id ? fn(p) : p)));
    this.save();
    return true;
  }

  private withTransaction(
    persona: Persona,
    tx: Omit<WalletTransaction, 'id' | 'timestamp'>,
    delta: number
  ): Persona {
    const transaction: WalletTransaction = { ...tx, id: newId(), timestamp: new Date() };
    return {
      ...persona,
      wallet: {
        balance: roundMoney(persona.wallet.balance + delta),
        transactions: [transaction, ...persona.wallet.transactions].slice(0, MAX_TRANSACTIONS)
      }
    };
  }

  // ---------------------------------------------------------------------------
  // Profiles
  // ---------------------------------------------------------------------------

  createPersona(type: PersonaType, name: string, storeName?: string): Persona {
    const cleanName = name.trim().slice(0, 20) || (type === PersonaType.SELLER ? 'Shopkeeper' : 'Shopper');

    let persona: Persona = {
      id: newId(),
      type,
      name: cleanName,
      storeName: type === PersonaType.SELLER
        ? (storeName?.trim().slice(0, 30) || `${cleanName}'s Shop`)
        : undefined,
      wallet: { balance: 0, transactions: [] },
      createdAt: new Date()
    };

    if (type === PersonaType.BUYER) {
      persona = this.withTransaction(
        persona,
        { type: 'load', amount: BUYER_WELCOME_BONUS, description: 'Welcome bonus' },
        BUYER_WELCOME_BONUS
      );
    }

    this.profilesSignal.update(list => [...list, persona]);
    this.activeIdSignal.set(persona.id);
    this.save();
    return persona;
  }

  /** Continue as an existing profile. */
  switchProfile(id: string): boolean {
    if (!this.profilesSignal().some(p => p.id === id)) return false;
    this.activeIdSignal.set(id);
    this.save();
    return true;
  }

  /** Go back to the profile picker. Nothing is deleted. */
  signOut(): void {
    this.activeIdSignal.set(null);
    this.save();
  }

  /** @deprecated kept for older callers - use signOut(). Profiles are no longer wiped. */
  switchPersona(): void {
    this.signOut();
  }

  deleteProfile(id: string): void {
    this.profilesSignal.update(list => list.filter(p => p.id !== id));
    if (this.activeIdSignal() === id) {
      this.activeIdSignal.set(null);
    }
    this.save();
  }

  renameStore(name: string): void {
    const clean = name.trim().slice(0, 30);
    if (!clean) return;
    this.updateActive(p => ({ ...p, storeName: clean }));
  }

  // ---------------------------------------------------------------------------
  // Money
  // ---------------------------------------------------------------------------

  loadMoney(amount: number): boolean {
    if (!this.persona() || !isPositiveAmount(amount) || amount > 1_000_000) return false;
    return this.updateActive(p =>
      this.withTransaction(p, { type: 'load', amount: roundMoney(amount), description: 'Money added to wallet' }, amount)
    );
  }

  // Seller creates a payment request and stores it
  createPaymentRequest(amount: number, saleId: string): PaymentRequest {
    const persona = this.persona();
    if (!persona) throw new Error('No persona selected');

    const request: PaymentRequest = {
      requestId: newId(),
      sellerId: persona.id,
      sellerName: persona.storeName || persona.name,
      amount: roundMoney(amount),
      saleId,
      timestamp: new Date(),
      status: 'pending'
    };

    this.storage.setJson(PAYMENT_REQUEST_KEY, request);
    return request;
  }

  getPaymentRequest(): PaymentRequest | null {
    const request = this.storage.getJson<PaymentRequest | null>(PAYMENT_REQUEST_KEY, null);
    if (!request) return null;
    return { ...request, timestamp: new Date(request.timestamp) };
  }

  /** Reasons a scanned payment request is rejected (null = fine to pay). */
  validatePaymentRequest(request: PaymentRequest): string | null {
    if (!request || typeof request.requestId !== 'string' || !request.requestId) {
      return 'This QR code is not a valid payment request.';
    }
    if (!isPositiveAmount(request.amount) || request.amount > 1_000_000) {
      return 'This payment request has an invalid amount.';
    }
    if (this.paidRequestIds().includes(request.requestId)) {
      return 'This payment request has already been paid.';
    }
    const persona = this.persona();
    if (persona && request.sellerId === persona.id) {
      return "You can't pay yourself.";
    }
    return null;
  }

  // Buyer scans and pays
  processPayment(paymentRequest: PaymentRequest): boolean {
    const buyer = this.persona();
    if (!buyer || buyer.type !== PersonaType.BUYER) return false;
    if (this.validatePaymentRequest(paymentRequest) !== null) return false;

    const amount = roundMoney(paymentRequest.amount);
    if (buyer.wallet.balance < amount) return false;

    this.updateActive(p =>
      this.withTransaction(
        p,
        {
          type: 'debit',
          amount,
          description: `Payment to ${paymentRequest.sellerName}`,
          toPersona: paymentRequest.sellerId
        },
        -amount
      )
    );

    // Remember the request so the same QR code can never be paid twice
    this.storage.setJson(
      PAID_REQUESTS_KEY,
      [...this.paidRequestIds(), paymentRequest.requestId].slice(-MAX_REMEMBERED_PAYMENTS)
    );

    // Same-device flow: let the seller's screen pick up the completed payment
    const stored = this.getPaymentRequest();
    if (stored && stored.requestId === paymentRequest.requestId) {
      this.storage.setJson(PAYMENT_REQUEST_KEY, { ...stored, status: 'completed' });
    }
    return true;
  }

  private paidRequestIds(): string[] {
    const ids = this.storage.getJson<string[]>(PAID_REQUESTS_KEY, []);
    return Array.isArray(ids) ? ids : [];
  }

  // Seller checks if payment was completed and updates their wallet
  checkAndCompletePayment(): { success: boolean; amount?: number } {
    const seller = this.persona();
    if (!seller || seller.type !== PersonaType.SELLER) {
      return { success: false };
    }

    const request = this.getPaymentRequest();
    if (!request || request.status !== 'completed' || request.sellerId !== seller.id) {
      return { success: false };
    }

    this.updateActive(p =>
      this.withTransaction(
        p,
        { type: 'credit', amount: request.amount, description: 'Payment received for sale', fromPersona: 'buyer' },
        request.amount
      )
    );
    this.clearPaymentRequest();
    return { success: true, amount: request.amount };
  }

  clearPaymentRequest(): void {
    this.storage.removeItem(PAYMENT_REQUEST_KEY);
  }

  /**
   * Seller confirms money was received. Used for cash, and for UPI/QR payments
   * made on another device (which this device cannot observe).
   */
  confirmManualPayment(amount: number, method: ManualPaymentMethod = 'upi'): boolean {
    const seller = this.persona();
    if (!seller || seller.type !== PersonaType.SELLER || !isPositiveAmount(amount)) {
      return false;
    }

    // The buyer already paid in-app on this device - credit exactly once
    if (method === 'upi') {
      const request = this.getPaymentRequest();
      if (request?.status === 'completed' && request.sellerId === seller.id) {
        return this.checkAndCompletePayment().success;
      }
    }

    const credited = roundMoney(amount);
    const ok = this.updateActive(p =>
      this.withTransaction(
        p,
        {
          type: 'credit',
          amount: credited,
          description: method === 'cash' ? 'Cash sale' : 'UPI payment received'
        },
        credited
      )
    );
    this.clearPaymentRequest();
    return ok;
  }

  getTransactionHistory(limit?: number): WalletTransaction[] {
    const transactions = this.transactions();
    return limit ? transactions.slice(0, limit) : transactions;
  }
}

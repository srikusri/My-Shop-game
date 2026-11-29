import { Injectable, signal, computed } from '@angular/core';
import { Subject } from 'rxjs';
import { StorageService } from './storage.service';
import { SoundService } from './sound.service';
import { GameState, Achievement, StoreTheme, GameEvent } from '../models/game.model';

const GAME_STATE_KEY = 'kids_game_state';
const CURRENT_THEME_KEY = 'kids_current_theme';
const UNLOCKED_THEMES_KEY = 'kids_unlocked_themes';
const CUSTOM_THEMES_KEY = 'custom_themes';

const BUILT_IN_THEMES: StoreTheme[] = [
  {
    id: 'classic',
    name: 'Classic Market',
    icon: '🏪',
    unlocked: true,
    cost: 0,
    colors: { primary: '#4F46E5', secondary: '#7C3AED', accent: '#F59E0B' }
  },
  {
    id: 'candy',
    name: 'Candy Shop',
    icon: '🍬',
    unlocked: true,
    cost: 0,
    colors: { primary: '#DB2777', secondary: '#C44569', accent: '#FFC312' }
  },
  {
    id: 'toy',
    name: 'Toy Store',
    icon: '🧸',
    unlocked: false,
    cost: 100,
    colors: { primary: '#2563EB', secondary: '#686DE0', accent: '#FFC312' }
  },
  {
    id: 'pet',
    name: 'Pet Shop',
    icon: '🐾',
    unlocked: false,
    cost: 200,
    colors: { primary: '#059669', secondary: '#00CEC9', accent: '#FDCB6E' }
  },
  {
    id: 'book',
    name: 'Book Store',
    icon: '📚',
    unlocked: false,
    cost: 300,
    colors: { primary: '#7C3AED', secondary: '#A29BFE', accent: '#FD79A8' }
  },
  {
    id: 'space',
    name: 'Space Station',
    icon: '🚀',
    unlocked: false,
    cost: 500,
    colors: { primary: '#1E293B', secondary: '#636E72', accent: '#10B981' }
  }
];

/** Black or white, whichever is more readable on the given #rrggbb colour. */
function readableTextOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#ffffff';
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.5 ? '#0f172a' : '#ffffff';
}

@Injectable({
  providedIn: 'root'
})
export class GameService {
  // Game state signals
  private gameStateSignal = signal<GameState>(this.getInitialGameState());

  gameState = this.gameStateSignal.asReadonly();
  level = computed(() => this.gameStateSignal().level);
  score = computed(() => this.gameStateSignal().score);
  coins = computed(() => this.gameStateSignal().coins);
  experience = computed(() => this.gameStateSignal().experience);
  experienceToNextLevel = computed(() => this.gameStateSignal().experienceToNextLevel);
  progressPercentage = computed(() => {
    const s = this.gameStateSignal();
    return s.experienceToNextLevel > 0
      ? Math.min(100, (s.experience / s.experienceToNextLevel) * 100)
      : 0;
  });
  dailyStreak = computed(() => this.gameStateSignal().dailyStreak);
  achievements = computed(() => this.gameStateSignal().achievements);

  private themesSignal = signal<StoreTheme[]>(BUILT_IN_THEMES.map(t => ({ ...t })));
  themes = this.themesSignal.asReadonly();

  private currentThemeSignal = signal<StoreTheme>(BUILT_IN_THEMES[0]);
  currentTheme = this.currentThemeSignal.asReadonly();

  private soundEnabledSignal = signal(true);
  soundEnabled = this.soundEnabledSignal.asReadonly();

  private eventsSubject = new Subject<GameEvent>();
  /** Level-ups, achievements and coin rewards - the app shell celebrates these. */
  events$ = this.eventsSubject.asObservable();

  constructor(
    private storage: StorageService,
    private soundService: SoundService
  ) {
    this.loadThemes();
    this.loadGameState();
    this.soundEnabledSignal.set(this.soundService.isEnabled());
    this.checkDailyStreak();
  }

  // ---------------------------------------------------------------------------
  // Initial data
  // ---------------------------------------------------------------------------

  private getInitialGameState(): GameState {
    return {
      level: 1,
      score: 0,
      coins: 50,
      experience: 0,
      experienceToNextLevel: 100,
      achievements: this.getInitialAchievements(),
      dailyStreak: 1,
      lastPlayDate: new Date().toDateString(),
      totalCoinsEarned: 50
    };
  }

  private getInitialAchievements(): Achievement[] {
    return [
      { id: 'first_scan', name: 'First Scan!', description: 'Scan your first item', icon: '📷', unlocked: false, progress: 0, maxProgress: 1 },
      { id: 'scanner_pro', name: 'Scanner Pro', description: 'Scan 10 items', icon: '⚡', unlocked: false, progress: 0, maxProgress: 10 },
      { id: 'first_sale', name: 'First Sale!', description: 'Complete your first sale', icon: '💰', unlocked: false, progress: 0, maxProgress: 1 },
      { id: 'sales_master', name: 'Sales Master', description: 'Complete 20 sales', icon: '🌟', unlocked: false, progress: 0, maxProgress: 20 },
      { id: 'inventory_expert', name: 'Inventory Expert', description: 'Add 15 items to inventory', icon: '📦', unlocked: false, progress: 0, maxProgress: 15 },
      { id: 'coin_collector', name: 'Coin Collector', description: 'Earn 500 coins', icon: '💎', unlocked: false, progress: 0, maxProgress: 500 },
      { id: 'week_streak', name: 'Week Warrior', description: 'Play for 7 days in a row', icon: '🔥', unlocked: false, progress: 0, maxProgress: 7 },
      { id: 'level_5', name: 'Rising Star', description: 'Reach level 5', icon: '⭐', unlocked: false, progress: 0, maxProgress: 5 }
    ];
  }

  // ---------------------------------------------------------------------------
  // Persistence
  // ---------------------------------------------------------------------------

  private loadGameState(): void {
    const saved = this.storage.getJson<Partial<GameState> | null>(GAME_STATE_KEY, null);
    if (!saved || typeof saved !== 'object') return;

    const defaults = this.getInitialGameState();
    const num = (v: unknown, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) ? v : fallback;

    // Merge saved achievements over the defaults so newly added ones appear
    const savedAchievements = Array.isArray(saved.achievements) ? saved.achievements : [];
    const achievements = defaults.achievements.map(def => {
      const s = savedAchievements.find(a => a?.id === def.id);
      if (!s) return def;
      return {
        ...def,
        unlocked: !!s.unlocked,
        progress: num(s.progress, 0),
        unlockedAt: s.unlockedAt ? new Date(s.unlockedAt) : undefined
      };
    });

    const coins = Math.max(0, num(saved.coins, defaults.coins));
    this.gameStateSignal.set({
      level: Math.max(1, num(saved.level, 1)),
      score: Math.max(0, num(saved.score, 0)),
      coins,
      experience: Math.max(0, num(saved.experience, 0)),
      experienceToNextLevel: Math.max(1, num(saved.experienceToNextLevel, 100)),
      achievements,
      dailyStreak: Math.max(1, num(saved.dailyStreak, 1)),
      lastPlayDate: typeof saved.lastPlayDate === 'string' ? saved.lastPlayDate : defaults.lastPlayDate,
      // Older saves did not track lifetime coins; the current balance is the best estimate
      totalCoinsEarned: Math.max(coins, num(saved.totalCoinsEarned, coins))
    });
  }

  private saveGameState(): void {
    this.storage.setJson(GAME_STATE_KEY, this.gameStateSignal());
  }

  private loadThemes(): void {
    const custom = this.storage.getJson<StoreTheme[]>(CUSTOM_THEMES_KEY, []);
    const unlockedIds = new Set(this.storage.getJson<string[]>(UNLOCKED_THEMES_KEY, []));

    const themes = [
      ...BUILT_IN_THEMES.map(t => ({ ...t, unlocked: t.unlocked || unlockedIds.has(t.id) })),
      ...(Array.isArray(custom) ? custom.filter(t => t?.id && t.colors) : [])
    ];
    this.themesSignal.set(themes);

    const currentId = this.storage.getItem(CURRENT_THEME_KEY);
    const current = themes.find(t => t.id === currentId && t.unlocked) ?? themes[0];
    this.currentThemeSignal.set(current);
    this.applyTheme(current);
  }

  private saveUnlockedThemes(): void {
    const ids = this.themesSignal().filter(t => t.unlocked && t.cost > 0).map(t => t.id);
    this.storage.setJson(UNLOCKED_THEMES_KEY, ids);
  }

  // ---------------------------------------------------------------------------
  // Daily streak
  // ---------------------------------------------------------------------------

  private checkDailyStreak(): void {
    const state = this.gameStateSignal();
    const today = new Date().toDateString();
    if (state.lastPlayDate === today) return;

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    if (state.lastPlayDate === yesterday.toDateString()) {
      const streak = state.dailyStreak + 1;
      this.updateGameState({ dailyStreak: streak, lastPlayDate: today });
      this.updateAchievementProgress('week_streak', streak);
      this.addCoins(10, 'Daily login bonus');
    } else {
      this.updateGameState({ dailyStreak: 1, lastPlayDate: today });
      this.saveGameState();
    }
  }

  // ---------------------------------------------------------------------------
  // Progress: XP, score, coins
  // ---------------------------------------------------------------------------

  /** Adds XP (handling several level-ups at once). Returns true if the player levelled up. */
  addExperience(amount: number): boolean {
    if (!(amount > 0)) return false;

    let { level, experience, experienceToNextLevel } = this.gameStateSignal();
    let bonusCoins = 0;
    let leveledUp = false;
    experience += amount;

    while (experience >= experienceToNextLevel) {
      experience -= experienceToNextLevel;
      level += 1;
      experienceToNextLevel = Math.floor(experienceToNextLevel * 1.5);
      bonusCoins += level * 10;
      leveledUp = true;
    }

    this.updateGameState({ level, experience, experienceToNextLevel });

    if (leveledUp) {
      this.eventsSubject.next({ type: 'levelUp', level, bonusCoins });
      this.updateAchievementProgress('level_5', level);
      this.addCoins(bonusCoins);
    } else {
      this.saveGameState();
    }
    return leveledUp;
  }

  addScore(points: number): void {
    if (!(points > 0)) return;
    this.updateGameState({ score: this.gameStateSignal().score + points });
    this.saveGameState();
  }

  addCoins(amount: number, reason?: string): void {
    if (!(amount > 0)) return;
    const state = this.gameStateSignal();
    const totalCoinsEarned = (state.totalCoinsEarned ?? state.coins) + amount;
    this.updateGameState({ coins: state.coins + amount, totalCoinsEarned });
    this.saveGameState();

    if (reason) {
      this.eventsSubject.next({ type: 'coins', amount, reason });
    }
    this.updateAchievementProgress('coin_collector', totalCoinsEarned);
  }

  spendCoins(amount: number): boolean {
    const state = this.gameStateSignal();
    if (amount >= 0 && state.coins >= amount) {
      this.updateGameState({ coins: state.coins - amount });
      this.saveGameState();
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // Achievements
  // ---------------------------------------------------------------------------

  unlockAchievement(achievementId: string): Achievement | null {
    const current = this.gameStateSignal().achievements.find(a => a.id === achievementId);
    if (!current || current.unlocked) return null;

    const unlocked: Achievement = {
      ...current,
      unlocked: true,
      progress: current.maxProgress,
      unlockedAt: new Date()
    };
    this.replaceAchievement(unlocked);
    this.saveGameState();

    this.eventsSubject.next({ type: 'achievement', achievement: unlocked });
    // Rewards come after the flag is set, so they cannot re-trigger this achievement
    this.addCoins(25);
    this.addExperience(50);
    return unlocked;
  }

  updateAchievementProgress(achievementId: string, progress: number): Achievement | null {
    const current = this.gameStateSignal().achievements.find(a => a.id === achievementId);
    if (!current || current.unlocked) return null;

    const next = Math.min(Math.max(progress, current.progress), current.maxProgress);
    if (next >= current.maxProgress) {
      return this.unlockAchievement(achievementId);
    }
    if (next !== current.progress) {
      this.replaceAchievement({ ...current, progress: next });
      this.saveGameState();
    }
    return null;
  }

  private replaceAchievement(updated: Achievement): void {
    this.gameStateSignal.update(state => ({
      ...state,
      achievements: state.achievements.map(a => (a.id === updated.id ? updated : a))
    }));
  }

  // ---------------------------------------------------------------------------
  // Themes
  // ---------------------------------------------------------------------------

  getAvailableThemes(): StoreTheme[] {
    return this.themesSignal();
  }

  unlockTheme(themeId: string): boolean {
    const theme = this.themesSignal().find(t => t.id === themeId);
    if (!theme || theme.unlocked || !this.spendCoins(theme.cost)) {
      return false;
    }
    this.themesSignal.update(list => list.map(t => (t.id === themeId ? { ...t, unlocked: true } : t)));
    this.saveUnlockedThemes();
    return true;
  }

  setTheme(themeId: string): void {
    const theme = this.themesSignal().find(t => t.id === themeId && t.unlocked);
    if (theme) {
      this.currentThemeSignal.set(theme);
      this.storage.setItem(CURRENT_THEME_KEY, themeId);
      this.applyTheme(theme);
    }
  }

  addCustomTheme(theme: StoreTheme): void {
    this.themesSignal.update(list => [...list, { ...theme, unlocked: true, cost: 0 }]);
    this.setTheme(theme.id);

    const customThemes = this.themesSignal().filter(t => t.id.startsWith('custom_'));
    this.storage.setJson(CUSTOM_THEMES_KEY, customThemes);
  }

  /** Push the theme's colours into the CSS variables the whole UI is built on. */
  private applyTheme(theme: StoreTheme): void {
    const root = document.documentElement;
    root.style.setProperty('--brand', theme.colors.primary);
    root.style.setProperty('--accent', theme.colors.accent);
    root.style.setProperty('--brand-contrast', readableTextOn(theme.colors.primary));
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme.colors.primary);
  }

  // ---------------------------------------------------------------------------
  // Sound
  // ---------------------------------------------------------------------------

  toggleSound(): void {
    const enabled = !this.soundEnabledSignal();
    this.soundEnabledSignal.set(enabled);
    this.soundService.setEnabled(enabled);
  }

  // ---------------------------------------------------------------------------
  // Game event handlers
  // ---------------------------------------------------------------------------

  onItemScanned(): void {
    this.addExperience(5);
    this.addScore(10);
    this.updateAchievementProgress('first_scan', 1);

    const scannedCount = this.bumpCounter('total_scans');
    this.updateAchievementProgress('scanner_pro', scannedCount);
  }

  onItemAdded(): void {
    this.addExperience(10);
    this.addScore(20);

    const itemCount = this.bumpCounter('total_items_added');
    this.updateAchievementProgress('inventory_expert', itemCount);
  }

  onSaleCompleted(total: number): void {
    const coins = Math.max(1, Math.floor(total / 10));
    this.addCoins(coins);
    this.addExperience(20);
    this.addScore(50);
    this.updateAchievementProgress('first_sale', 1);

    const salesCount = this.bumpCounter('total_sales');
    this.updateAchievementProgress('sales_master', salesCount);
  }

  private bumpCounter(key: string): number {
    const next = (parseInt(this.storage.getItem(key) || '0', 10) || 0) + 1;
    this.storage.setItem(key, String(next));
    return next;
  }

  private updateGameState(updates: Partial<GameState>): void {
    this.gameStateSignal.update((state: GameState) => ({ ...state, ...updates }));
  }
}

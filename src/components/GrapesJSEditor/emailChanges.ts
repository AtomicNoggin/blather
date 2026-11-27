import type { EmailSettings } from '@/lib/offlineEmails';
import type { EditorMode } from './types';

export class EmailChanges {
  private saved: boolean;
  private savedSettings: EmailSettings;
  private baselines: Record<EditorMode, string | null> = { basic: null, code: null };
  private changedAcrossModes = false;

  constructor(isNew: boolean, settings: EmailSettings) {
    this.saved = !isNew;
    this.savedSettings = { ...settings };
  }

  setBaseline(mode: EditorMode, source: string) {
    this.baselines[mode] = source;
  }

  sourceChanged(mode: EditorMode, source: string) {
    return (
      this.changedAcrossModes || this.baselines[mode] === null || this.baselines[mode] !== source
    );
  }

  switchMode(mode: EditorMode, source: string) {
    this.changedAcrossModes = this.sourceChanged(mode, source);
  }

  markSaved(mode: EditorMode, source: string, settings: EmailSettings) {
    this.setBaseline(mode, source);
    this.changedAcrossModes = false;
    this.savedSettings = { ...settings };
    this.saved = true;
  }

  markSettingsSaved(settings: EmailSettings, updateSource: (source: string) => string) {
    const baselines = { ...this.baselines };
    for (const mode of ['basic', 'code'] as const) {
      if (baselines[mode] !== null) baselines[mode] = updateSource(baselines[mode]);
    }
    this.baselines = baselines;
    this.savedSettings = { ...settings };
    this.saved = true;
  }

  hasChanges(settings: EmailSettings, mode: EditorMode, source?: string) {
    const saved = this.savedSettings;
    return (
      !this.saved ||
      settings.name !== saved.name ||
      settings.title !== saved.title ||
      settings.summary !== saved.summary ||
      settings.summaryImage !== saved.summaryImage ||
      settings.locale !== saved.locale ||
      (source !== undefined && this.sourceChanged(mode, source))
    );
  }
}

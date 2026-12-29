import type { EditorStore } from '@core/editor/store/EditorStore';
import type { TypographyConfig } from '@core/sheets/domain/TypographyConfig';
import type { RefreshDocumentAction } from '@core/editor/actions/RefreshDocumentAction';
import type { LinkedSheetsSync } from '@core/sheets/services/LinkedSheetsSync';

/**
 * Updates typography on the Sheet named by the caller. Font size,
 * family, and letter spacing all affect pixel-width measurements used
 * by the line splitter, so document re-derivation is debounced to keep
 * slider drags smooth without leaving the layout stale. When the sheet
 * belongs to a link group, the same typography rides across to every
 * linked sibling. No-op when `sheetId` names no sheet in the current
 * state.
 */
export class UpdateTypographyAction {
  constructor(
    private readonly store: EditorStore,
    private readonly refresh: RefreshDocumentAction,
    private readonly linkedSheetsSync: LinkedSheetsSync,
  ) {}

  execute(sheetId: string, patch: Partial<TypographyConfig>): void {
    const target = this.store.sheet(sheetId);
    if (!target) return;
    const updated = target.with({ typographyConfig: { ...target.typographyConfig, ...patch } });
    this.store.commit('Change typography', `typography:${target.id}:${Object.keys(patch).join(',')}`);
    this.store.patch({ sheets: this.linkedSheetsSync.applyStyleEdit(updated, this.store.snapshot().sheets) });

    this.refresh.execute();
  }
}

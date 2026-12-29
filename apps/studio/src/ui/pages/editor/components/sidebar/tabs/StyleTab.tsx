import { memo, useMemo } from 'react';
import type { ControlField } from '@core/templates/domain/definition/ControlField';
import { FieldsSection } from '@ui/_shared/components/controls/sections/FieldsSection';
import { Section } from '@ui/_shared/components/controls/sections/Section';
import { Select } from '@ui/_shared/components/controls/fields/Select';
import { EditorTab, type SheetScope } from '@ui/pages/editor/components/sidebar/tabs/EditorTab';
import { useSheets } from '@ui/_shared/contexts/modules/SheetsContext';
import { useCustomizedControlIds } from '@ui/pages/editor/hooks/useCustomizedControlIds';
import { useSheetScripts } from '@ui/_shared/hooks/useSheetScripts';
import { ElementAnimationScope } from '@core/elements/domain/ElementAnimationScope';
import { useElements } from '@ui/_shared/contexts/modules/ElementsContext';
import { Slider } from '@ui/_shared/components/controls/fields/Slider';
import { Toggle } from '@ui/_shared/components/controls/fields/Toggle';

interface StyleTabProps {
  sheetScope: SheetScope;
}

interface StyleGroup {
  title: string;
  fields: ControlField[];
}

const UNGROUPED_TITLE = 'Style';
const VARIANT_SECTION_TITLE = 'Preset';
const VARIANT_FIELD_LABEL = 'Preset';

export const StyleTab = memo(function StyleTab({ sheetScope }: StyleTabProps) {
  const sheets = useSheets();
  const elements = useElements();
  const activeSheet = sheetScope.activeSheet;
  const customizedIds = useCustomizedControlIds(activeSheet);
  const scripts = useSheetScripts(activeSheet);
  const styleGroups = useMemo<StyleGroup[]>(() => {
    const order: string[] = [];
    const map = new Map<string, ControlField[]>();
    for (const field of activeSheet.template.styleControls) {
      // A control over how the template moves is shown beside the
      // animation it moves, which is not here.
      if (field.group === 'motion') continue;
      const key = field.subgroup ?? UNGROUPED_TITLE;
      if (!map.has(key)) {
        map.set(key, []);
        order.push(key);
      }
      map.get(key)!.push(field);
    }
    return order.map(key => ({ title: titleCase(key), fields: map.get(key)! }));
  }, [activeSheet.template]);

  const variants = activeSheet.template.variants;
  const variantOptions = useMemo(
    () => variants.map((v, i) => ({ value: String(i), label: v.label })),
    [variants],
  );
  const showVariantPicker = variants.length >= 2;

  const styleValuesMap = activeSheet.styleValues.values;
  // Single-group tabs hide the inner Section header — the EditorTab title is enough.
  const hideInnerTitles = !showVariantPicker && styleGroups.length <= 1;

  const fadeDuration = (scope: ElementAnimationScope, fallback: number) => {
    const held = activeSheet.animations.get(scope);
    if (held?.kind === 'replaced') {
      const duration = held.animation.params.duration;
      if (typeof duration === 'number') return Math.round(duration * 1000);
    }
    return fallback;
  };
  const setFadeDuration = (scope: ElementAnimationScope, presetId: 'fade-in' | 'fade-out', ms: number) => {
    const durationFieldId = presetId === 'fade-in' ? 'fade-in-duration' : 'fade-out-duration';
    const durationField = activeSheet.template.styleControls.find((field) => field.id === durationFieldId);
    if (durationField) {
      sheets.actions.style.updateControl.execute(durationField, ms / 1000);
    }
    if (ms === 0) {
      sheets.actions.style.setAnimation.disable(scope);
      return;
    }
    const held = activeSheet.animations.get(scope);
    if (held?.kind !== 'replaced' || held.animation.presetId !== presetId) {
      sheets.actions.style.setAnimation.apply(scope, presetId);
    }
    const control = elements.services.animationCatalog.byId(presetId)?.controls.find((candidate) => candidate.id === 'duration');
    if (control) sheets.actions.style.setAnimation.setControl(scope, control, ms / 1000);
  };

  return (
    <EditorTab
      title="Style"
      sheetScope={sheetScope}
      onResetToTemplate={() => sheets.actions.style.resetSlice.execute('style')}
    >
      {showVariantPicker && (
        <Section title={VARIANT_SECTION_TITLE}>
          <Select
            label={VARIANT_FIELD_LABEL}
            value={String(activeSheet.resolveVariantIndex())}
            options={variantOptions}
            onChange={(value) => sheets.actions.style.updateVariant.execute(Number(value))}
          />
        </Section>
      )}
      <Section title="Shadow">
        <Toggle
          label="Drop shadow"
          value={activeSheet.typographyConfig.shadowEnabled}
          onChange={(shadowEnabled) => sheets.actions.style.updateTypography.execute(activeSheet.id, { shadowEnabled })}
        />
        <Slider
          label="Opacity"
          value={Math.round(activeSheet.typographyConfig.shadowOpacity * 100)}
          min={0}
          max={100}
          step={1}
          unit="%"
          disabled={!activeSheet.typographyConfig.shadowEnabled}
          onChange={(shadowOpacity) => sheets.actions.style.updateTypography.execute(activeSheet.id, { shadowOpacity: shadowOpacity / 100 })}
        />
        <Slider
          label="Blur / Softness"
          value={Math.round(activeSheet.typographyConfig.shadowBlur * 100)}
          min={0}
          max={50}
          step={1}
          unit="%"
          disabled={!activeSheet.typographyConfig.shadowEnabled}
          onChange={(shadowBlur) => sheets.actions.style.updateTypography.execute(activeSheet.id, { shadowBlur: shadowBlur / 100 })}
        />
        <Slider
          label="Distance"
          value={Math.round(activeSheet.typographyConfig.shadowDistance * 100)}
          min={0}
          max={30}
          step={1}
          unit="%"
          disabled={!activeSheet.typographyConfig.shadowEnabled}
          onChange={(shadowDistance) => sheets.actions.style.updateTypography.execute(activeSheet.id, { shadowDistance: shadowDistance / 100 })}
        />
        <Slider
          label="Angle"
          value={activeSheet.typographyConfig.shadowAngle}
          min={0}
          max={360}
          step={1}
          unit="°"
          disabled={!activeSheet.typographyConfig.shadowEnabled}
          onChange={(shadowAngle) => sheets.actions.style.updateTypography.execute(activeSheet.id, { shadowAngle })}
        />
      </Section>
      <Section title="Caption fades">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-fg-secondary">
            <span>Fade In</span>
            <input
              type="range"
              min={0}
              max={500}
              step={10}
              value={fadeDuration(ElementAnimationScope.SEGMENTS, 0)}
              onChange={(event) => setFadeDuration(ElementAnimationScope.SEGMENTS, 'fade-in', Number(event.currentTarget.value))}
            />
            <span className="tabular-nums">{fadeDuration(ElementAnimationScope.SEGMENTS, 0)} ms</span>
          </label>
          <label className="flex flex-col gap-1 text-xs text-fg-secondary">
            <span>Fade Out</span>
            <input
              type="range"
              min={0}
              max={500}
              step={10}
              value={fadeDuration(ElementAnimationScope.SEGMENTS_EXIT, 0)}
              onChange={(event) => setFadeDuration(ElementAnimationScope.SEGMENTS_EXIT, 'fade-out', Number(event.currentTarget.value))}
            />
            <span className="tabular-nums">{fadeDuration(ElementAnimationScope.SEGMENTS_EXIT, 0)} ms</span>
          </label>
        </div>
      </Section>
      {styleGroups.length === 0 ? (
        !showVariantPicker && (
          <p className="py-6 text-center text-sm text-fg-faint">
            This template has no style controls.
          </p>
        )
      ) : (
        styleGroups.map(group => (
          <FieldsSection
            key={group.title}
            title={hideInnerTitles ? undefined : group.title}
            fields={group.fields}
            values={styleValuesMap}
            customizedIds={customizedIds}
            scripts={scripts}
            onChange={(field, value) => sheets.actions.style.updateControl.execute(field, value)}
          />
        ))
      )}
    </EditorTab>
  );
});

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

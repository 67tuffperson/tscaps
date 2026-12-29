import { Document, Line, Segment, TimeFragment, Word } from '@tscaps/engine';
import type { EditorStore } from '@core/editor/store/EditorStore';
import type { DocumentDeriver } from '@core/editor/services/DocumentDeriver';
import type { ApplyTimeTagWriter } from '@core/apply-time-rules/services/ApplyTimeTagWriter';

export type CaptionLineMode = 'normal' | 'one-word';

export class RestructureCaptionsAction {
  constructor(
    private readonly store: EditorStore,
    private readonly deriver: DocumentDeriver,
    private readonly applyTimeTags: ApplyTimeTagWriter,
  ) {}

  setLineMode(mode: CaptionLineMode): void {
    const snap = this.store.snapshot();
    if (!snap.document) return;
    const document = this.partitionByMode(snap.document, mode);
    this.commit(document);
  }

  setQuotes(enabled: boolean): void {
    const snap = this.store.snapshot();
    if (!snap.document) return;
    const sections = snap.document.sections.map((section) => section.with({
      segments: section.segments.map((segment) => this.setSegmentQuotes(segment, enabled)),
    }));
    this.commit(snap.document.with({ sections }));
  }

  private partitionByMode(document: Document, mode: CaptionLineMode): Document {
    const sections = document.sections.map((section) => {
      const words = section.segments.flatMap((segment) => segment.getWords())
        .filter((word) => word.text.trim().length > 0);
      const groups = mode === 'one-word'
        ? words.map((word) => [word])
        : this.normalGroups(words);
      const segments = groups.map((group, index) => new Segment({
        lines: [new Line({ words: group })],
        customTime: new TimeFragment(group[0]!.time.start, group[group.length - 1]!.time.end),
      }));
      return section.with({ segments });
    });
    return document.with({ sections });
  }

  private normalGroups(words: ReadonlyArray<Word>): ReadonlyArray<ReadonlyArray<Word>> {
    const groups: Word[][] = [];
    let group: Word[] = [];
    for (let i = 0; i < words.length; i++) {
      const word = words[i]!;
      if (group.length > 0) {
        const previous = group[group.length - 1]!;
        const pause = word.time.start - previous.time.end;
        if ((group.length >= 4 && pause > 0.35) || group.length >= 6) {
          groups.push(group);
          group = [];
        }
      }
      group.push(word);
    }
    if (group.length > 0) groups.push(group);
    return groups;
  }

  private setSegmentQuotes(segment: Segment, enabled: boolean): Segment {
    const lines = segment.lines.map((line) => line.with({
      words: line.words.map((word) => word),
    }));
    if (lines.length === 0) return segment;
    const firstLine = lines[0]!;
    const lastLine = lines[lines.length - 1]!;
    const firstWords = [...firstLine.words];
    const lastWords = [...lastLine.words];
    if (firstWords.length === 0 || lastWords.length === 0) return segment;

    firstWords[0] = this.withEdgeQuote(firstWords[0]!, 'start', enabled);
    if (lastLine === firstLine) {
      if (lastWords.length === 1) {
        firstWords[0] = this.withEdgeQuote(firstWords[0]!, 'end', enabled);
      } else {
        lastWords[lastWords.length - 1] = this.withEdgeQuote(
          lastWords[lastWords.length - 1]!,
          'end',
          enabled,
        );
      }
    } else {
      lastWords[lastWords.length - 1] = this.withEdgeQuote(lastWords[lastWords.length - 1]!, 'end', enabled);
    }
    const nextLines = lines.map((line, index) => {
      if (index === 0) return line.with({ words: firstWords });
      if (index === lines.length - 1) return line.with({ words: lastWords });
      return line;
    });
    return segment.with({ lines: nextLines });
  }

  private withEdgeQuote(word: Word, edge: 'start' | 'end', enabled: boolean): Word {
    let text = word.text;
    if (edge === 'start') {
      text = text.startsWith('"') ? text.slice(1) : text;
      if (enabled) text = `"${text}`;
    } else {
      text = text.endsWith('"') ? text.slice(0, -1) : text;
      if (enabled) text = `${text}"`;
    }
    return word.with({ text, displayText: text });
  }

  private commit(document: Document): void {
    const snap = this.store.snapshot();
    const released = this.applyTimeTags.releaseRest(document, new Set(document.getSegments().map((segment) => segment.id)));
    const withEffects = this.deriver.reapplyEffects(released, snap.sheets, snap.video.duration, snap.decorationOverrides);
    const geometry = snap.frameLayout ? { videoWidth: snap.frameLayout.width, videoHeight: snap.frameLayout.height } : null;
    const retagged = this.deriver.retag(withEffects, snap.sheets, geometry);
    this.store.commit('Restructure transcript captions');
    this.store.patch({ document: retagged });
  }
}

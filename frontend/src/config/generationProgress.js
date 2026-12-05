// Progress as reported by POST /generate-stream. Every step shown here is real:
// nothing is ticked off on a timer.
export const INITIAL_PROGRESS = {
  stage: 'grounding', // grounding | script | drawing
  checking: null, // notes | wikipedia | summary
  sourceType: null, // local_document | wikipedia | scientific_synthesis | fallback
  sourceLabel: '',
  panelsDone: 0,
  panelsTotal: 3,
};

export function applyProgressEvent(progress, event) {
  switch (event?.stage) {
    case 'checking':
      return { ...progress, checking: event.source || null };
    case 'source':
      return { ...progress, sourceType: event.source_type || 'fallback', sourceLabel: event.citation_label || '' };
    case 'script':
      return { ...progress, stage: 'script' };
    case 'drawing':
      return { ...progress, stage: 'drawing', panelsTotal: event.total || progress.panelsTotal };
    case 'panel':
      return { ...progress, stage: 'drawing', panelsDone: event.done ?? progress.panelsDone, panelsTotal: event.total || progress.panelsTotal };
    default:
      return progress;
  }
}

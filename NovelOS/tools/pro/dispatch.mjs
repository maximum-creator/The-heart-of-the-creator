import { readChapterContext } from './canon.mjs';
import { configuredWriterModel, deputyId, deputyModelFor, writerId, writerModels } from './writer-route.mjs';

const risks = [
  'creative_difficulty', 'viewpoint_change', 'relationship_turn', 'foreshadow_payoff',
  'timeline_jump', 'volume_end', 'cross_chapter_replan', 'unresolved_conflict', 'sample_review',
];
const deep = ['cross_chapter_replan', 'unresolved_conflict'];
const sceneDesign = ['viewpoint_change', 'relationship_turn', 'foreshadow_payoff', 'timeline_jump', 'cross_chapter_replan'];

export const chapterPlanSchema = {
  type: 'object',
  properties: {
    bookId: { type: 'string', pattern: '^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$' },
    chapter: { type: 'integer', minimum: 1, maximum: 99999999 },
    parentVersion: { type: 'string', pattern: '^(GENESIS|[a-f0-9]{64})$' },
    requiredFactKeys: { type: 'array', maxItems: 10, items: { type: 'string' } },
    activeThreads: { type: 'array', maxItems: 10, items: { type: 'string' } },
    sceneMode: { enum: ['SINGLE_FOCUS', 'ENSEMBLE'] },
    writerModel: { enum: Object.keys(writerModels), description: 'Optional assertion of the project writer. This field does not change the route.' },
    risks: { type: 'array', uniqueItems: true, items: { enum: risks },
      description: 'Use unresolved_conflict only for an unresolved cross-chapter hard conflict.' },
  },
  required: ['bookId', 'chapter', 'parentVersion', 'requiredFactKeys', 'risks'],
  additionalProperties: false,
};

export function planChapter(vault, input = {}) {
  if (!vault) throw new Error('Set NOVELOS_PRO_VAULT to an existing private Canon directory');
  const { bookId, chapter, parentVersion, requiredFactKeys, risks: flags, activeThreads = [], sceneMode, writerModel } = input;
  const projectWriter = configuredWriterModel();
  if (writerModel !== undefined && (typeof writerModel !== 'string' || writerModels[writerModel] !== projectWriter)) {
    throw new Error('WRITER_CONFIGURATION_MISMATCH: writerModel must match the installed project.');
  }
  if (!Number.isSafeInteger(chapter) || chapter < 1 || chapter > 99999999
    || typeof parentVersion !== 'string' || !/^(GENESIS|[a-f0-9]{64})$/u.test(parentVersion)
    || (sceneMode !== undefined && !['SINGLE_FOCUS', 'ENSEMBLE'].includes(sceneMode))
    || !Array.isArray(requiredFactKeys) || !Array.isArray(flags)
    || flags.length > risks.length || new Set(flags).size !== flags.length
    || flags.some((flag) => !risks.includes(flag))) throw new Error('Invalid chapter plan identity, keys or risk flags');

  const context = readChapterContext(vault, bookId, requiredFactKeys, activeThreads);
  const baseline = { bookId, chapter: context.chapter, version: context.version };
  if (chapter !== context.chapter + 1 || parentVersion !== context.version) {
    return { decision: 'STALE_BASELINE', baseline, nextChapter: context.chapter + 1 };
  }
  if (context.missing.length) return { decision: 'MISSING_EVIDENCE', baseline, missing: context.missing };

  const detected = context.dueCount > 0 && !flags.includes('foreshadow_payoff') ? [...flags, 'foreshadow_payoff'] : flags;
  const needsSceneDesign = sceneDesign.some((flag) => detected.includes(flag));
  const needsCreativeSupport = detected.includes('creative_difficulty');
  const mode = deep.some((flag) => detected.includes(flag)) ? 'DEEP'
    : needsSceneDesign || needsCreativeSupport || detected.includes('volume_end') ? 'STANDARD' : 'FAST';
  const beforeDraft = [
    ...(mode === 'DEEP' ? ['novelos-pro-arbiter'] : []),
    ...(needsSceneDesign ? ['novelos-pro-dramaturg'] : []),
    ...(needsCreativeSupport && !needsSceneDesign ? [deputyId] : []),
  ];
  const requiresReading = mode !== 'FAST' || chapter <= 3 || flags.includes('sample_review');
  const afterDraft = [
    ...(requiresReading ? ['novelos-pro-reader'] : []),
    'novelos-pro-continuity',
  ];
  return {
    decision: 'READY_FOR_HANDOFF', mode, bookId, chapter, parentVersion, risks: detected, requiresReading,
    ...(sceneMode && { sceneMode, requiresCastActions: sceneMode === 'ENSEMBLE' }),
    dispatch: {
      director: 'novelos-pro-director', beforeDraft, writer: writerId, writerModel: projectWriter, afterDraft,
      ...(beforeDraft.includes(deputyId) && { deputyModel: deputyModelFor(projectWriter) }),
      onStateChange: 'novelos-pro-curator',
    },
    context,
  };
}

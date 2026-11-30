import { createHash } from 'node:crypto';

const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
const text = (value, max = 120) => typeof value === 'string' && Boolean(value.trim()) && [...value].length <= max;
const id = (value) => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/u.test(value);
const sha = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function inspectStoryDesign(input) {
  const { bookId, volumeId, volume, rules, characters } = input ?? {};
  const missing = [];
  if (!id(bookId)) missing.push('bookId');
  if (!id(volumeId)) missing.push('volumeId');
  function fields(record, keys, label) {
    return Object.fromEntries(keys.map((key) => {
      const value = record?.[key];
      const max = { name: 24, voice: 52, condition: 58, limit: 58, cost: 58, goal: 75, redLine: 75 }[key] ?? 120;
      if (!text(value, max)) missing.push(label + '.' + key);
      return [key, value];
    }));
  }
  function cards(list, max, label, keys) {
    if (!Array.isArray(list) || list.length < 1 || list.length > max) {
      missing.push(label);
      return [];
    }
    const seen = new Set();
    return list.map((card, index) => {
      const path = label + '[' + index + ']';
      const key = card?.id;
      if (!object(card) || !id(key) || seen.has(key)) missing.push(path + '.id');
      seen.add(key);
      return { id: key, ...fields(card, keys, path) };
    });
  }
  const normalized = { bookId, volumeId, volume: fields(volume, ['readerPromise', 'irreversibleChange', 'payoff'], 'volume'),
    rules: cards(rules, 10, 'rules', ['condition', 'limit', 'cost']),
    characters: cards(characters, 8, 'characters', ['name', 'goal', 'leverage', 'redLine', 'blindSpot', 'voice']) };
  return missing.length ? { decision: 'DESIGN_INCOMPLETE', missing }
    : { decision: 'DESIGN_READY_FOR_AUTHOR', designSha256: sha(normalized), design: normalized };
}

export function selectStoryDesign(input, bookId) {
  const checked = inspectStoryDesign(input?.design);
  const { approval, focus } = input ?? {};
  if (checked.decision !== 'DESIGN_READY_FOR_AUTHOR') return checked;
  if (checked.design.bookId !== bookId || approval?.designSha256 !== checked.designSha256
    || !text(approval?.authorRef, 180)) return { decision: 'DESIGN_APPROVAL_REQUIRED' };
  const select = (ids, cards) => Array.isArray(ids) && ids.length >= 1 && ids.length <= 2 && new Set(ids).size === ids.length
    && ids.every((key) => cards.some((card) => card.id === key));
  if (!select(focus?.rules, checked.design.rules) || !select(focus?.characters, checked.design.characters)) {
    return { decision: 'DESIGN_FOCUS_REQUIRED' };
  }
  const { design } = checked;
  return { decision: 'DESIGN_FOCUS_READY', designSha256: checked.designSha256, volumeId: design.volumeId,
    rules: design.rules.filter(({ id }) => focus.rules.includes(id)),
    characters: design.characters.filter(({ id }) => focus.characters.includes(id)) };
}

export function useStoryDesign(brief, design) {
  for (const key of ['designConstraints', 'voiceNotes']) {
    if (brief[key] !== undefined && !Array.isArray(brief[key])) throw new Error('Expected a list for ' + key);
  }
  const rules = design.rules.map(({ condition, limit, cost }) => `条件：${condition}。限制：${limit}。代价：${cost}。`);
  const cast = design.characters.map(({ name, goal, redLine }) => `${name}想要${goal}。底线：${redLine}。`);
  return { ...brief,
    designConstraints: [...new Set([...rules, ...cast, ...(brief.designConstraints ?? [])])],
    voiceNotes: [...new Set([...design.characters.map(({ name, voice }) => name + '：' + voice), ...(brief.voiceNotes ?? [])])],
  };
}

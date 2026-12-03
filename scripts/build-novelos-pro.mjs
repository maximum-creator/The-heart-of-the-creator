#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allowedWriterModels, deputyId, deputyModelFor, writerId, writerModels } from '../NovelOS/tools/pro/writer-route.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const pro = path.join(root, 'pro');
const manifest = JSON.parse(fs.readFileSync(path.join(pro, 'model-routes.json'), 'utf8'));
const json = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const director = 'novelos-pro-director';
const marketAgents = new Set([director, 'novelos-pro-dramaturg', 'novelos-pro-continuity', 'novelos-pro-arbiter', 'novelos-pro-curator']);
const marketSkills = new Set(['pro-directing', 'pro-scene', 'pro-series-planning', 'pro-canon', 'pro-local-edit']);
const roleMcp = {
  'novelos-pro-dramaturg': ['novelos_pro_evaluate_work'],
  'novelos-pro-continuity': ['novelos_pro_plan_chapter'],
  'novelos-pro-arbiter': ['novelos_pro_review_impact'],
};

export function loadProBindings(source, roles, { market = false, useMarketSources = market } = {}) {
  const skills = path.join(source, 'skills');
  const available = new Set(fs.readdirSync(skills, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name));
  const used = new Set();
  const bindings = new Map();
  for (const id of Object.keys(roles)) {
    const agentPath = useMarketSources && marketAgents.has(id) ? path.join(pro, 'market', id + '.md') : path.join(source, 'agents', id + '.md');
    const agent = fs.readFileSync(agentPath, 'utf8').replace(/\r\n/g, '\n');
    const metadata = agent.match(/^---\n([\s\S]*?)\n---\n/u)?.[1] ?? '';
    const list = (key) => metadata.match(new RegExp('^' + key + ': \\[([^\\]]*)\\]$', 'm'))?.[1]
      .split(',').map((item) => item.trim()).filter(Boolean);
    const tools = list('tools');
    const selected = list('skills');
    if (!tools || !selected?.length || selected.length > 2 || new Set(selected).size !== selected.length
      || tools.includes('all') || selected.some((skill) => !available.has(skill))) throw new Error('Invalid Pro bindings: ' + id);
    const required = market ? [] : (roleMcp[id] ?? []);
    const nativeWriting = market && id === director ? ['list_project_files', 'create_file_or_folder', 'write_file_content'] : [];
    const allowed = market && id !== director ? [] : ['read_file_content', 'call_sub_agent', ...required, ...nativeWriting];
    if (new Set(tools).size !== tools.length || tools.some((tool) => !allowed.includes(tool))
      || [...required, ...nativeWriting].some((tool) => !tools.includes(tool))) {
      throw new Error('Unexpected Pro tool permissions: ' + id);
    }
    if (!tools.includes('read_file_content') && selected.length !== 1) throw new Error('Inline exactly one Pro skill: ' + id);
    const definitions = selected.map((skill) => {
      used.add(skill);
      const skillPath = useMarketSources && marketSkills.has(skill) ? path.join(pro, 'market', skill + '.md') : path.join(skills, skill, 'SKILL.md');
      const definition = fs.readFileSync(skillPath, 'utf8').replace(/\r\n/g, '\n');
      const frontmatter = definition.match(/^---\n([\s\S]*?)\n---\n/u);
      if (!frontmatter?.[1].split('\n').includes('name: ' + skill) || !definition.slice(frontmatter[0].length).trim()) {
        throw new Error('Invalid Pro skill definition: ' + skill);
      }
      return definition.slice(frontmatter[0].length).trim();
    });
    bindings.set(id, { agent, tools, skills: selected, definitions });
  }
  const orphaned = [...available].filter((skill) => !used.has(skill));
  if (orphaned.length) throw new Error('Unassigned Pro skills: ' + orphaned.join(', '));
  for (const [id, { tools, skills }] of bindings) {
    if (skills.includes('pro-drafting') !== (id === writerId) || (id === writerId && tools.length)
      || tools.includes('call_sub_agent') !== (id === director)) throw new Error('Invalid single-writer dispatch: ' + id);
  }
  return bindings;
}

export function validateProRoutes(roles) {
  const ids = ['director', 'dramaturg', 'opus', 'gemini', 'reader', 'editor', 'continuity', 'curator', 'arbiter'];
  if (Object.keys(roles).length !== ids.length || ids.some((id) => !Object.hasOwn(roles, 'novelos-pro-' + id))) {
    throw new Error('Unexpected role set');
  }
  if (!allowedWriterModels.includes(roles[writerId].model?.modelName)) throw new Error('Invalid project writer route');
  if (roles[deputyId].model?.modelName !== deputyModelFor(roles[writerId].model.modelName)) throw new Error('Invalid project deputy route');
  const effortLevels = ['low', 'medium', 'high'];
  for (const [id, { model, cap, effortByMode }] of Object.entries(roles)) {
    if (!/^novelos-pro-[a-z]+(?:-[a-z]+)*$/.test(id) || !model?.modelId || !model?.modelName || !Number.isInteger(cap) || cap < 1024) {
      throw new Error('Invalid Pro role ' + id);
    }
    if (model.modelId !== 'feelfish' || !model.modelName.startsWith('feelfish/') || model.modelName.startsWith('feelfish/gemini-3')) {
      throw new Error('Pro requires a FeelFish Cloud route and Gemini 4 for Gemini roles: ' + id);
    }
    if (!effortLevels.includes(model.reasoningEffort) || model.enableThinkingMode !== true
      || (effortByMode && Object.entries(effortByMode).some(([mode, effort]) =>
        !['FAST', 'STANDARD', 'DEEP'].includes(mode) || !effortLevels.includes(effort)))) {
      throw new Error('Invalid Pro thinking settings: ' + id);
    }
    if (['temperature', 'top_p', 'top_k', 'topP', 'topK'].some((key) => Object.hasOwn(model, key))) {
      throw new Error('Pro uses provider sampling defaults: ' + id);
    }
  }
}

export function buildPro(destination, writerPreset = 'CARBON', { market = false } = {}) {
  if (!Object.hasOwn(writerModels, writerPreset)) throw new Error('Choose --writer=carbon or --writer=opus');
  const project = structuredClone(manifest);
  project.roles[writerId].model.modelName = writerModels[writerPreset];
  project.roles[deputyId].model.modelName = deputyModelFor(writerModels[writerPreset]);
  validateProRoutes(project.roles);
  const source = path.join(pro, '.feelfish');
  const bindings = loadProBindings(source, project.roles, { market });
  const target = path.resolve(destination);
  fs.mkdirSync(target);
  const ff = path.join(target, '.feelfish');
  fs.mkdirSync(path.join(ff, 'agents'), { recursive: true });
  fs.cpSync(path.join(source, 'skills'), path.join(ff, 'skills'), { recursive: true });
  if (market) {
    for (const skill of marketSkills) {
      fs.copyFileSync(path.join(pro, 'market', skill + '.md'), path.join(ff, 'skills', skill, 'SKILL.md'));
    }
  }
  const routing = Object.entries(project.roles);
  for (const [id, { agent, tools, definitions }] of bindings) {
    // Embed the only skill where the role cannot read a project file.
    const content = tools.includes('read_file_content') ? agent : agent.trimEnd() + '\n\n' + definitions[0] + '\n';
    fs.writeFileSync(path.join(ff, 'agents', id + '.md'), content, { flag: 'wx' });
  }
  const solution = { version: 1, name: 'NovelOS Pro ' + project.version + (market ? ' · FeelFish 协作修订' : ''), primaryAgentId: director,
    description: market ? '在 FeelFish 内直接构思、派写单稿、审读和定点返工。可将候选稿保存到作者指定的项目位置。'
      : '卷级策划、单稿创作、独立审计、局部精修和作者批准后的章节交接。',
    agents: routing.map(([id, route]) => ({ id, recommendedModel: route.model })) };
  fs.mkdirSync(path.join(ff, 'solutions'));
  json(path.join(ff, 'solutions', 'feelfish-custom.json'), solution);
  json(path.join(ff, 'solution.json'), { currentSolutionId: 'feelfish-custom',
    agentModels: Object.fromEntries(routing.map(([id, route]) => [id, route.model])) });
  json(path.join(target, 'model-routes.json'), project);
  for (const name of ['chapters', 'roles', 'outline', 'rules', 'records', 'assets', 'objects', 'inspirations']) {
    fs.mkdirSync(path.join(target, name));
  }
  const file = 'rules/项目约定.md';
  fs.writeFileSync(path.join(target, file), '# NovelOS Pro\n\n草稿只进入当前试写项目，正式设定与作者偏好由作者确认。模型窗口截断保留原始证据，需下一次明确安排才能补写。\n', { flag: 'wx' });
  json(path.join(target, 'feelfish.json'), { projectType: 'novel', rules: [{ relativePath: file }],
    chapters: [], roles: [], outline: [], records: [], assets: [], objects: [], inspirations: [], fileMeta: {}, fileTreeOrder: {} });
  fs.copyFileSync(path.join(root, 'LICENSE'), path.join(target, 'LICENSE'), fs.constants.COPYFILE_EXCL);
  if (market) {
    fs.copyFileSync(path.join(pro, 'market', 'README.md'), path.join(target, 'README.md'), fs.constants.COPYFILE_EXCL);
    return target;
  }
  for (const source of ['README.md', 'AGENTS.md', 'scene-packet.example.json', 'chapter-plan.example.json', 'chapter-handoff.example.json',
    'runtime-observation.example.json', 'canon-candidate.example.json', 'quality-review.example.json', 'MARKETPLACE.md']) {
    fs.copyFileSync(path.join(pro, source), path.join(target, source), fs.constants.COPYFILE_EXCL);
  }
  fs.cpSync(path.join(pro, 'templates'), path.join(target, 'templates'), { recursive: true });
  for (const source of ['NovelOS/tools/pro/workflow.mjs', 'NovelOS/tools/pro/mcp.mjs', 'NovelOS/tools/pro/dispatch.mjs', 'NovelOS/tools/pro/canon.mjs', 'NovelOS/tools/pro/run.mjs', 'NovelOS/tools/pro/quality-review.mjs', 'NovelOS/tools/pro/runtime-audit.mjs', 'NovelOS/tools/pro/work-readiness.mjs', 'NovelOS/tools/pro/rework.mjs', 'NovelOS/tools/pro/story-prep.mjs', 'NovelOS/tools/pro/story-design.mjs', 'NovelOS/tools/pro/writer-route.mjs', 'NovelOS/tools/eval/chapter-length.mjs', 'NovelOS/tools/eval/raw-prose-delivery-audit.mjs']) {
    const to = path.join(target, source);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(root, source), to, fs.constants.COPYFILE_EXCL);
  }
  json(path.join(target, 'mcp-config.template.json'), { type: 'stdio', command: 'node',
    args: ['<PRO_ROOT>/NovelOS/tools/pro/mcp.mjs'], cwd: '<PRO_ROOT>',
    env: { NOVELOS_PRO_VAULT: '<EXISTING_PRIVATE_CANON_VAULT>' } });
  return target;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [destination, ...options] = process.argv.slice(2);
  const writers = options.filter((option) => /^--writer=(carbon|opus)$/u.test(option));
  const market = options.includes('--market');
  if (!destination || writers.length > 1 || options.length !== writers.length + Number(market)) {
    throw new Error('Usage: node scripts/build-novelos-pro.mjs <new-output-directory> [--market] [--writer=carbon|--writer=opus]');
  }
  process.stdout.write(buildPro(destination, writers[0]?.slice('--writer='.length).toUpperCase(), { market }) + '\n');
}

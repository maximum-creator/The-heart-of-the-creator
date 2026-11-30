import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { isDeepStrictEqual } from 'node:util';
import { checkPacket, lockIssue, applyEdit } from './workflow.mjs';
import { chapterPlanSchema, planChapter } from './dispatch.mjs';
import { prepareChapter, readReworkHistory, reviewChapterImpact, verifyChapterDelivery } from './canon.mjs';
import { evaluateWorkReadiness } from './work-readiness.mjs';
import { planAuthorRework, checkAuthorRework } from './rework.mjs';
import { configuredWriterModel } from './writer-route.mjs';

const version = '1.18.1';
const str = { type: 'string' };
const object = { type: 'object' };
const props = (properties, required) => ({ type: 'object', properties, required, additionalProperties: false });
const tools = [
  ['novelos_pro_evaluate_work', 'Review early positioning or route a novel or script work order and check its review evidence.', props({
    format: { enum: ['NOVEL', 'VERTICAL_DRAMA', 'LONG_DRAMA', 'COMIC_DRAMA'] }, phase: { enum: ['POSITIONING', 'DESIGN'] },
    story: object, unit: object, review: object, artifact: str, design: object,
  }, ['format']), evaluateWorkReadiness],
  ['novelos_pro_plan_chapter', 'Plan one chapter with approved evidence, relevant story threads and due payoffs.', chapterPlanSchema,
    (args) => planChapter(process.env.NOVELOS_PRO_VAULT, args)],
  ['novelos_pro_prepare_chapter', 'Compile the writer packet from approved facts and explicit decisions for all due threads.', props({
    bookId: str, chapter: { type: 'integer', minimum: 1 }, parentVersion: str, brief: object,
    factKeys: { type: 'array', maxItems: 10, items: str }, dueDecisions: { type: 'array', items: object }, requiresReading: { type: 'boolean' },
    sceneMode: { enum: ['SINGLE_FOCUS', 'ENSEMBLE'] }, castActions: { type: 'array', minItems: 2, maxItems: 5, items: object },
    lengthTarget: props({ metric: { enum: ['han', 'visible'] }, min: { type: 'integer', minimum: 1 },
      max: { type: 'integer', minimum: 1 } }, ['metric', 'min', 'max']),
  }, ['bookId', 'chapter', 'parentVersion', 'brief', 'factKeys', 'dueDecisions']),
    (args) => prepareChapter(process.env.NOVELOS_PRO_VAULT, { ...args, writerModel: configuredWriterModel() })],
  ['novelos_pro_review_impact', 'Preview the impact of a proposed old-chapter change on approved chapters and staged candidates.', props({
    bookId: str, sourceChapter: { type: 'integer', minimum: 1 }, sourceFinalSha256: str, headVersion: str,
    changedFactKeys: { type: 'array', maxItems: 50, items: str }, previousTailChanged: { type: 'boolean' }, proposedFinal: str,
  }, ['bookId', 'sourceChapter', 'sourceFinalSha256', 'headVersion', 'changedFactKeys']),
    (args) => reviewChapterImpact(process.env.NOVELOS_PRO_VAULT, args)],
  ['novelos_pro_check_packet', 'Check a minimal scene packet before writing.', props({ packet: object }, ['packet']), ({ packet }) => checkPacket(packet)],
  ['novelos_pro_check_delivery', 'Check raw delivery and look up a locally captured receipt for the exact prepared run.', props({
    raw: str, finishReason: str, finishEvidence: object, handoff: object, runId: str,
  }, ['raw']), (args) => verifyChapterDelivery(process.env.NOVELOS_PRO_VAULT, args)],
  ['novelos_pro_lock_issue', 'Bind one unique quote and reading issue to the original prose.', props({ prose: str, proseSha256: str, kind: { enum: ['KEEP', 'LOCAL', 'STRUCTURAL'] }, quote: str, reason: str }, ['prose', 'proseSha256', 'kind']), lockIssue],
  ['novelos_pro_apply_edit', 'Apply a locked single edit or an author-scoped rework batch.', props({
    prose: str, order: object, replacement: { anyOf: [str, object] },
  }, ['prose', 'order', 'replacement']), applyEdit],
  ['novelos_pro_plan_rework', 'Lock up to five author-selected passages and route structural or Canon changes to review.', props({
    prose: str, proseSha256: str, issues: { type: 'array', maxItems: 5, items: object },
  }, ['prose', 'proseSha256', 'issues']), planAuthorRework],
  ['novelos_pro_check_rework', 'Check every replacement against its author feedback and require a separate reviewer.', props({
    prose: str, order: object, replacement: object, report: object,
  }, ['prose', 'order', 'replacement', 'report']), checkAuthorRework],
  ['novelos_pro_rework_history', 'Read a run’s archived drafts, or return the exact selected version and its predecessor diff.', props({
    bookId: str, runId: str, candidateSha256: str,
  }, ['bookId', 'runId']), (args) => readReworkHistory(process.env.NOVELOS_PRO_VAULT, args)],
];
const listTools = () => tools.map(([name, description, inputSchema]) => ({ name, description, inputSchema }));
const findTool = (name) => tools.find(([toolName]) => toolName === name);
const print = (value) => process.stdout.write(JSON.stringify(value) + '\n');
const send = (message) => print({ jsonrpc: '2.0', ...message });

function checkInstallation() {
  const read = (file) => JSON.parse(fs.readFileSync(new URL('../../../' + file, import.meta.url), 'utf8'));
  const project = read('feelfish.json');
  const routes = read('model-routes.json');
  const config = read('.feelfish/solution.json');
  if (project.projectType !== 'novel' || config.currentSolutionId !== 'feelfish-custom' || routes.version !== version
    || Object.keys(config.agentModels).length !== Object.keys(routes.roles).length
    || Object.entries(routes.roles).some(([id, route]) => !isDeepStrictEqual(config.agentModels[id], route.model))) {
    throw new Error('Inconsistent Pro package. Build or extract a fresh FeelFish project.');
  }
  const handoff = read('chapter-handoff.example.json');
  // The quick check must remain independent of any real project or configured vault.
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'novelos-pro-check-'));
  try {
    const writerModel = configuredWriterModel();
    const prepared = prepareChapter(vault, { ...handoff, writerModel });
    if (prepared.decision !== 'READY_TO_WRITE') throw new Error('Example handoff failed: ' + prepared.decision);
    return { decision: 'OFFLINE_READY', version, roles: Object.keys(routes.roles).length, writerModel, mcpTools: tools.length,
      example: prepared.decision, scope: 'OFFLINE_FIXTURE' };
  } finally {
    fs.rmdirSync(vault);
  }
}

function runLocal(args) {
  const [command, name, input] = args;
  if (command === 'list' && args.length === 1) return print({ tools: listTools() });
  if (command === 'doctor' && args.length === 1) return print(checkInstallation());
  if (command !== 'call' || args.length !== 3) {
    throw new Error('Usage: node mcp.mjs doctor | list | call <tool-name> <input.json|->');
  }
  const action = findTool(name);
  if (!action) throw new Error('Unknown NovelOS Pro tool: ' + name);
  const source = fs.readFileSync(input === '-' ? 0 : input, 'utf8');
  const parameters = JSON.parse(source.replace(/^\uFEFF/u, ''));
  if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters)) {
    throw new Error('Expected a JSON object containing the tool arguments');
  }
  print(action[3](parameters));
}

async function serve() {
  const loop = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of loop) {
    let request;
    try { request = JSON.parse(line); }
    catch { send({ id: null, error: { code: -32700, message: 'Invalid JSON' } }); continue; }
    if (!request || typeof request !== 'object' || Array.isArray(request) || request.jsonrpc !== '2.0'
      || typeof request.method !== 'string' || (Object.hasOwn(request, 'id') && !['string', 'number'].includes(typeof request.id))) {
      send({ id: null, error: { code: -32600, message: 'Invalid JSON-RPC request' } });
      continue;
    }
    if (request.id === undefined) continue;
    const { id, method, params } = request;
    if (method === 'initialize') {
      send({ id, result: { protocolVersion: ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25'].includes(params?.protocolVersion) ? params.protocolVersion : '2024-11-05',
        serverInfo: { name: 'novelos-pro', version }, capabilities: { tools: {} } } });
    } else if (method === 'ping') send({ id, result: {} });
    else if (method === 'tools/list') send({ id, result: { tools: listTools() } });
    else if (method === 'tools/call') {
      const action = findTool(params?.name);
      if (!action) { send({ id, error: { code: -32602, message: 'Unknown NovelOS Pro tool' } }); continue; }
      try {
        const result = action[3](params?.arguments ?? {});
        send({ id, result: { isError: false, content: [{ type: 'text', text: JSON.stringify(result) }] } });
      } catch (error) { send({ id, result: { isError: true, content: [{ type: 'text', text: error.message }] } }); }
    } else send({ id, error: { code: -32601, message: 'Unknown method' } });
  }
}

if (process.argv.length === 2) {
  await serve();
} else {
  try {
    runLocal(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}

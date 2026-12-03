import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { buildPro, loadProBindings, validateProRoutes } from '../scripts/build-novelos-pro.mjs';
import { applyEdit, checkDelivery, checkPacket, lockIssue } from '../NovelOS/tools/pro/workflow.mjs';

const source = fileURLToPath(new URL('../pro/', import.meta.url));
const fixture = JSON.parse(fs.readFileSync(path.join(source, 'scene-packet.example.json'), 'utf8'));
const quote = '她心里十分为难。';
const prose = '第一章 鞋摊\n\n她把钥匙搁在鞋盒上。\n\n' + quote + '\n\n来领鞋的人转身走了。';
const raw = prose + '\n[NOVELOS END]\n';

test('scene handoff validates the writer input and rejects unbounded context', () => {
  assert.equal(checkPacket(fixture).decision, 'PACKET_READY');
  assert.equal(checkPacket({ ...fixture, choiceAndCost: '' }).decision, 'BLOCK_PACKET');
  assert.equal(checkPacket({ ...fixture, previousTail: '字'.repeat(601), report: 'hidden' }).decision, 'BLOCK_PACKET');
});

test('delivery distinguishes stoppage, missing receipt, unclosed prose and leaked commentary', () => {
  assert.equal(checkDelivery({ raw, finishReason: 'length' }).decision, 'INCOMPLETE_RAW');
  assert.equal(checkDelivery({ raw, finishReason: 'max_tokens' }).decision, 'INCOMPLETE_RAW');
  assert.equal(checkDelivery({ raw }).decision, 'REVIEW_WITHOUT_STOP_RECEIPT');
  assert.equal(checkDelivery({ raw: prose, finishReason: 'stop' }).decision, 'INCOMPLETE_RAW');
  assert.equal(checkDelivery({ raw: raw.replace(quote, '以下是正文。'), finishReason: 'stop' }).decision, 'BLOCK_DELIVERY');
  assert.equal(checkDelivery({ raw: '第一章 鞋摊\n\n她正要说，\n[NOVELOS END]', finishReason: 'stop' }).decision, 'BLOCK_DELIVERY');
});

test('structural failures stay upstream and local revisions preserve every byte outside the exact quote', () => {
  const packet = checkDelivery({ raw, finishReason: 'end_turn' });
  const issue = { prose, proseSha256: packet.proseSha256, quote, reason: '动作已经交代犹豫，重复解释使下一句失效。' };
  assert.equal(lockIssue({ ...issue, kind: 'STRUCTURAL' }).decision, 'RETURN_TO_ARCHITECT');
  const { order } = lockIssue({ ...issue, kind: 'LOCAL' });
  const edit = applyEdit({ prose, order, replacement: '她的手还在鞋盒上。' });
  assert.equal(edit.revised, prose.replace(quote, '她的手还在鞋盒上。'));
  assert.throws(() => applyEdit({ prose: prose + '旧', order, replacement: '' }), /hash mismatch/);
  assert.throws(() => applyEdit({ prose, order, replacement: '新\n开头' }), /one changed local/);
  assert.throws(() => lockIssue({ ...issue, kind: 'LOCAL', quote: '不存在的句子。' }), /exactly once/);
});

test('Pro package has exact routing, embedded writer rules and a runnable MCP over stdio', (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'novelos-pro-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = buildPro(path.join(temp, 'project'));
  assert.throws(() => buildPro(root), /EEXIST/);
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  const manifest = JSON.parse(read('model-routes.json'));
  const bindings = loadProBindings(path.join(root, '.feelfish'), manifest.roles);
  assert.equal(new Set([...bindings.values()].flatMap(({ skills }) => skills)).size, 9);
  assert.deepEqual(bindings.get('novelos-pro-director').skills, ['pro-directing', 'pro-series-planning']);
  assert.deepEqual(bindings.get('novelos-pro-dramaturg').skills, ['pro-scene']);
  assert.equal(bindings.has('novelos-pro-operator'), false);
  assert.match(read('MARKETPLACE.md'), /MIT 开源/);
  assert.match(read('AGENTS.md'), /mcp\.mjs doctor/);
  const active = JSON.parse(read('.feelfish/solution.json'));
  const solution = JSON.parse(read('.feelfish/solutions/feelfish-custom.json'));
  assert.equal(solution.primaryAgentId, 'novelos-pro-director');
  assert.equal(solution.agents.length, 9);
  assert.deepEqual([...bindings].filter(([, { skills }]) => skills.includes('pro-drafting')).map(([id]) => id), ['novelos-pro-gemini']);
  assert.deepEqual([...bindings].filter(([, { tools }]) => tools.includes('call_sub_agent')).map(([id]) => id), ['novelos-pro-director']);
  assert.deepEqual(active.agentModels['novelos-pro-opus'], manifest.roles['novelos-pro-opus'].model);
  for (const [role, expected] of Object.entries({
    director: 'feelfish/claude-sonnet-5-5',
    continuity: 'feelfish/claude-sonnet-5-5',
    arbiter: 'feelfish/gemini-4-neon',
    opus: 'feelfish/claude-opus-5-5',
    gemini: 'feelfish/gemini-4-carbon',
    dramaturg: 'feelfish/claude-sonnet-5-5',
    reader: 'feelfish/claude-sonnet-5-5',
    editor: 'feelfish/claude-sonnet-5-5',
    curator: 'feelfish/gemini-4-neon',
  })) {
    const id = 'novelos-pro-' + role;
    assert.equal(active.agentModels[id].modelName, expected);
    assert.equal(active.agentModels[id].modelId, 'feelfish');
    assert.deepEqual(solution.agents.find((agent) => agent.id === id).recommendedModel, active.agentModels[id]);
  }
  for (const role of ['director', 'continuity']) {
    const route = manifest.roles['novelos-pro-' + role];
    assert.equal(active.agentModels['novelos-pro-' + role].reasoningEffort, 'low');
    assert.deepEqual(route.effortByMode, { FAST: 'low', STANDARD: 'medium', DEEP: 'medium' });
  }
  assert.equal(active.agentModels['novelos-pro-arbiter'].reasoningEffort, 'medium');
  assert.equal(active.agentModels['novelos-pro-curator'].reasoningEffort, 'low');
  assert.match(read('templates/longform-handoff.md'), /唯一|两章离线应验例/);
  assert.match(read('.feelfish/agents/novelos-pro-continuity.md'), /pro-continuity/);
  assert.match(read('.feelfish/agents/novelos-pro-curator.md'), /pro-canon/);
  const opus = read('.feelfish/agents/novelos-pro-opus.md');
  assert.match(opus, /^tools: \[\]$/m);
  assert.match(opus, /question.*suggestion.*tradeoff/);
  assert.equal(opus.match(/^---$/gm).length, 2);
  const carbon = read('.feelfish/agents/novelos-pro-gemini.md');
  assert.match(carbon, /^tools: \[\]$/m);
  assert.match(carbon, /从一件已经开始/);
  assert.equal(fs.existsSync(path.join(root, '.feelfish/agents/novelos-pro-opus-writer.md')), false);
  assert.match(read('.feelfish/agents/novelos-pro-director.md'), /DIRECT_CHECK_REQUIRED/);
  const mutated = structuredClone(manifest.roles);
  mutated['novelos-pro-opus'].model.temperature = 0.8;
  assert.throws(() => validateProRoutes(mutated), /sampling defaults/);
  delete mutated['novelos-pro-opus'].model.temperature;
  mutated['novelos-pro-curator'].model.modelName = 'feelfish/gemini-3.8-flash';
  assert.throws(() => validateProRoutes(mutated), /Gemini 4/);
  const rpc = [
    { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    { id: 2, method: 'tools/list' },
    { id: 3, method: 'tools/call', params: { name: 'novelos_pro_check_packet', arguments: { packet: fixture } } },
    { id: 4, method: 'tools/call', params: { name: 'novelos_pro_apply_edit', arguments: { prose } } },
    { id: 5, method: 'tools/call', params: { name: 'novelos_pro_plan_chapter',
      arguments: { bookId: 'test-book', chapter: 1, parentVersion: 'GENESIS', requiredFactKeys: [], risks: ['volume_end'] } } },
    { id: 6, method: 'tools/call', params: { name: 'novelos_pro_review_impact', arguments: {
      bookId: 'test-book', sourceChapter: 1, sourceFinalSha256: 'a'.repeat(64), headVersion: 'b'.repeat(64),
      changedFactKeys: [], previousTailChanged: false,
    } } },
    { id: 7, method: 'tools/call', params: { name: 'novelos_pro_prepare_chapter', arguments: {
      bookId: 'test-book', chapter: 1, parentVersion: 'GENESIS',
      brief: Object.fromEntries(Object.entries(fixture).filter(([key]) => key !== 'hardFacts')), factKeys: [], dueDecisions: [],
    } } },
    { id: 8, method: 'tools/call', params: { name: 'novelos_pro_evaluate_work',
      arguments: { format: 'COMIC_DRAMA', story: {}, unit: {} } } },
    { id: 9, method: 'tools/call', params: { name: 'novelos_pro_evaluate_work',
      arguments: JSON.parse(read('templates/positioning.example.json')) } },
  ];
  const vault = path.join(temp, 'vault');
  fs.mkdirSync(vault);
  const run = spawnSync(process.execPath, [path.join(root, 'NovelOS/tools/pro/mcp.mjs')], {
    env: { ...process.env, NOVELOS_PRO_VAULT: vault },
    encoding: 'utf8', input: 'null\n' + rpc.map((x) => JSON.stringify({ jsonrpc: '2.0', ...x })).join('\n') + '\n'
  });
  assert.equal(run.status, 0, run.stderr);
  const [invalid, init, list, resp, bad, routed, impact, prepared, work, positioning] = run.stdout.trim().split('\n').map(JSON.parse);
  assert.equal(invalid.error.code, -32600);
  assert.equal(init.result.serverInfo.version, manifest.version);
  assert.equal(list.result.tools.length, 11);
  assert.deepEqual([...bindings].map(([id, { tools }]) => [id, tools.filter((tool) => tool.startsWith('novelos_pro_'))])
    .filter(([, tools]) => tools.length), [
    ['novelos-pro-dramaturg', ['novelos_pro_evaluate_work']],
    ['novelos-pro-continuity', ['novelos_pro_plan_chapter']],
    ['novelos-pro-arbiter', ['novelos_pro_review_impact']],
  ]);
  assert.ok(list.result.tools.some((tool) => tool.name === 'novelos_pro_review_impact'));
  assert.equal(JSON.parse(resp.result.content[0].text).decision, 'PACKET_READY');
  assert.equal(bad.result.isError, true);
  const plan = JSON.parse(routed.result.content[0].text);
  assert.equal(plan.mode, 'STANDARD');
  assert.deepEqual(plan.dispatch.beforeDraft, []);
  assert.equal(plan.requiresReading, true);
  assert.equal(plan.dispatch.writer, 'novelos-pro-gemini');
  assert.equal(JSON.parse(impact.result.content[0].text).decision, 'STALE_BASELINE');
  assert.equal(JSON.parse(prepared.result.content[0].text).decision, 'READY_TO_WRITE');
  assert.equal(JSON.parse(work.result.content[0].text).decision, 'RETURN_TO_DEVELOPMENT');
  assert.equal(JSON.parse(positioning.result.content[0].text).decision, 'POSITIONING_REVIEW');
  const local = (args, input, env = { ...process.env, NOVELOS_PRO_VAULT: vault }) => spawnSync(
    process.execPath, [path.join(root, 'NovelOS/tools/pro/mcp.mjs'), ...args], { input, env, encoding: 'utf8' },
  );
  const listed = local(['list']);
  assert.equal(listed.status, 0, listed.stderr);
  assert.deepEqual(JSON.parse(listed.stdout), list.result);
  const doctor = local(['doctor'], undefined, { ...process.env, NOVELOS_PRO_VAULT: path.join(temp, 'missing-vault') });
  assert.equal(doctor.status, 0, doctor.stderr);
  assert.deepEqual(JSON.parse(doctor.stdout), { decision: 'OFFLINE_READY', version: manifest.version,
    roles: 9, writerModel: 'feelfish/gemini-4-carbon', mcpTools: 11, example: 'READY_TO_WRITE', scope: 'OFFLINE_FIXTURE' });
  const configPath = path.join(root, '.feelfish/solution.json');
  const originalConfig = read('.feelfish/solution.json');
  const brokenConfig = structuredClone(active);
  brokenConfig.agentModels['novelos-pro-gemini'].modelName = 'feelfish/gemini-4-neon';
  try {
    fs.writeFileSync(configPath, JSON.stringify(brokenConfig));
    const broken = local(['doctor']);
    assert.equal(broken.status, 1);
    assert.equal(broken.stdout, '');
    assert.match(broken.stderr, /Inconsistent Pro package/);
  } finally {
    fs.writeFileSync(configPath, originalConfig);
  }
  const call = (name, input) => local(['call', name, '-'], JSON.stringify(input));
  for (const [request, response] of [[rpc[2], resp], [rpc[4], routed], [rpc[5], impact], [rpc[6], prepared],
    [rpc[7], work], [rpc[8], positioning]]) {
    const result = call(request.params.name, request.params.arguments);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), JSON.parse(response.result.content[0].text));
  }
  const fromFile = local(['call', 'novelos_pro_plan_chapter', path.join(root, 'chapter-plan.example.json')]);
  assert.equal(fromFile.status, 0, fromFile.stderr);
  assert.equal(JSON.parse(fromFile.stdout).decision, 'READY_FOR_HANDOFF');
  const invalidInput = local(['call', 'novelos_pro_plan_chapter', '-'], '[]');
  assert.equal(invalidInput.status, 1);
  assert.equal(invalidInput.stdout, '');
  assert.match(invalidInput.stderr, /JSON object/);
  assert.equal(call('approve', {}).status, 1);
  assert.deepEqual(fs.readdirSync(vault), []);

  const canon = path.join(root, 'NovelOS/tools/pro/canon.mjs');
  const candidate = path.join(root, 'canon-candidate.example.json');
  const quality = path.join(root, 'quality-review.example.json');
  const cli = (...args) => spawnSync(process.execPath, [canon, ...args], { encoding: 'utf8' });
  assert.match(cli('stage', vault, candidate).stderr, /QUALITY_REPORT_MISSING/);
  assert.equal(JSON.parse(cli('audit', vault, candidate, quality).stdout).decision, 'QUALITY_REVIEW_SAVED');
  assert.equal(JSON.parse(cli('stage', vault, candidate).stdout).decision, 'CANDIDATE_STAGED');
  const review = JSON.parse(cli('review', vault, 'example-book', 'chapter-01-a').stdout);
  assert.equal(review.decision, 'AUTHOR_REVIEW_REQUIRED');
  assert.equal(review.proof.quality.stateChanges[0].key, 'knowledge:伙计.钥匙位置');
  assert.equal(review.proof.quality.stateChanges[0].line, 3);
  const archived = JSON.parse(cli('rework-save', vault, candidate).stdout);
  assert.equal(archived.decision, 'REWORK_VERSION_SAVED');
  const history = JSON.parse(cli('rework-history', vault, 'example-book', 'chapter-01-a').stdout);
  assert.equal(history.versions.length, 1);
  assert.equal(history.decisionHistoryHead.eventSha256, archived.eventSha256);
  const selection = path.join(temp, 'select.json');
  fs.writeFileSync(selection, JSON.stringify({ bookId: 'example-book', runId: 'chapter-01-a',
    candidateSha256: archived.candidateSha256, expectedEventSha256: archived.eventSha256, authorRef: 'packaged CLI fixture' }));
  const chosen = JSON.parse(cli('rework-select', vault, selection).stdout);
  const approved = cli('approve', vault, 'example-book', 'chapter-01-a', archived.candidateSha256,
    'packaged CLI fixture', '--selection=' + chosen.selectionSha256, '--manual-delivery-reviewed');
  assert.equal(JSON.parse(approved.stdout).decision, 'CANON_APPROVED');
});

test('market package supports native draft dispatch and saving without local receipts or custom tools', (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'novelos-pro-market-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = buildPro(path.join(temp, 'project'), 'CARBON', { market: true });
  const ff = path.join(root, '.feelfish');
  const read = (file) => fs.readFileSync(path.join(ff, file), 'utf8');
  const routes = JSON.parse(fs.readFileSync(path.join(root, 'model-routes.json'), 'utf8'));
  const bindings = loadProBindings(ff, routes.roles, { market: true, useMarketSources: false });
  assert.deepEqual(bindings.get('novelos-pro-director').tools,
    ['call_sub_agent', 'list_project_files', 'read_file_content', 'create_file_or_folder', 'write_file_content']);
  assert.deepEqual([...bindings].filter(([, { tools }]) => tools.includes('write_file_content')).map(([id]) => id),
    ['novelos-pro-director']);
  assert.match(read('agents/novelos-pro-director.md'), /只派 novelos-pro-gemini 一次/);
  assert.match(read('agents/novelos-pro-director.md'), /总导演不得代写/);
  assert.match(read('skills/pro-directing/SKILL.md'), /派单必须附上相应摘录或已确认事实/);
  for (const [id, { agent, definitions, tools }] of bindings) {
    assert.doesNotMatch([agent, ...definitions].join('\n'), /novelos_pro_|DISPATCH_GRANTED|DIRECT_CHECK_REQUIRED|run\.mjs|rework-save|templates\/acceptance/);
    if (id !== 'novelos-pro-director') {
      assert.deepEqual(tools, []);
      assert.ok(agent.trimEnd().endsWith(definitions[0]));
    }
  }
  assert.equal(fs.existsSync(path.join(root, 'NovelOS')), false);
  assert.equal(fs.existsSync(path.join(root, 'mcp-config.template.json')), false);
});

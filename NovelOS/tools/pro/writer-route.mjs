import fs from 'node:fs';

export const writerId = 'novelos-pro-gemini';
export const writerModels = Object.freeze({
  CARBON: 'feelfish/gemini-4-carbon',
  OPUS: 'feelfish/claude-opus-5-5',
});
export const allowedWriterModels = Object.freeze(Object.values(writerModels));

export function configuredWriterModel() {
  const packaged = new URL('../../../model-routes.json', import.meta.url);
  const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
  const installed = fs.existsSync(packaged);
  const route = read(installed ? packaged : new URL('../../../pro/model-routes.json', import.meta.url)).roles?.[writerId]?.model;
  if (route?.modelId !== 'feelfish' || !allowedWriterModels.includes(route.modelName)) {
    throw new Error('Invalid project writer route. Build the project with Carbon or Opus.');
  }
  if (installed) {
    const { currentSolutionId, agentModels: active } = read(new URL('../../../.feelfish/solution.json', import.meta.url));
    if (currentSolutionId !== 'feelfish-custom' || active?.[writerId]?.modelId !== 'feelfish'
      || active[writerId].modelName !== route.modelName
      || Object.hasOwn(active, 'novelos-pro-opus-writer')) {
      throw new Error('WRITER_CONFIGURATION_MISMATCH: import a fresh project with the chosen writer preset.');
    }
  }
  return route.modelName;
}

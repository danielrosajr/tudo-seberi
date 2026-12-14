import { readFile } from 'node:fs/promises';
import { parseFile } from './parse.js';
export { prepare } from './parse.js';
export async function preview(path, cityMap) {
  return parseFile(path, await readFile(path, 'utf8'), cityMap);
}

import { CourseData } from '../types';

const norm = (s = '') => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Limpeza visual: uma estação por id/título+banca. Não apaga dados;
 *  mantém a cópia com mais progresso, depois a mais recente. */
export function dedupeStations(courses: CourseData[]): CourseData[] {
  const byKey = new Map<string, CourseData>();
  for (const c of courses) {
    const key = c.demoType === 'pcmg-teste' ? 'pcmg-previa' : `${norm(c.title)}|${norm(c.banca)}`;
    const prev = byKey.get(key);
    const score = (x: CourseData) => (x.materials?.filter(m => m.completed).length || 0) * 1e13 + (x.updatedAt || 0);
    if (!prev || score(c) > score(prev)) byKey.set(key, c);
  }
  return [...byKey.values()];
}
export const isProtectedPreview = (c: CourseData) => c.demoType === 'pcmg-teste' || c.id.startsWith('estacao-pcmg-teste-');

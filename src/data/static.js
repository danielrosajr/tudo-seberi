// Instalado como repository.js somente no artefato independente de leitura.
import { validateRows } from './model.js';
import { selectRows } from './modes.js';

export function createRepository({ pilot }) {
  return {
    async list() {
      const response = await fetch('/catalog.json', {
        cache: 'no-store', redirect: 'error', credentials: 'omit',
        signal: globalThis.AbortSignal?.timeout?.(15000),
      });
      if (!response.ok) throw Error('Catálogo indisponível');
      const rows = await response.json();
      const result = validateRows(rows);
      result.forEach((row, i) => {
        const cover = rows[i].cover;
        if (cover && (pilot ? /^\/media\/[a-f0-9]{64}\.(svg|webp)$/ : /^\/media\/[a-f0-9]{64}\.webp$/).test(cover))
          row.staticCover = cover;
        row.details = { horarios: rows[i].horarios };
        if (!pilot) Object.assign(row.details, { instagram: rows[i].instagram, facebook: rows[i].facebook });
        row.simulated = pilot === true;
      });
      if (pilot) return result.filter(r => r.demo && r.id.startsWith('lab-') && r.published && r.verified);
      return selectRows(result, 'production').filter(r => !r.id.startsWith('lab-'));
    },
  };
}

export function readLocalFile() {
  throw Error('Importação indisponível no catálogo.');
}

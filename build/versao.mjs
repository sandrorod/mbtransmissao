// Padrão de versões do Estúdio ao Vivo (Versionamento Semântico, como a maioria dos programas):
//   MAIOR.MENOR.CORREÇÃO  ex.: 1.4.2
//   - CORREÇÃO (1.4.2 → 1.4.3): só conserta problemas.            npm run versao:correcao
//   - MENOR    (1.4.2 → 1.5.0): traz recursos novos, nada quebra.   npm run versao:recurso
//   - MAIOR    (1.4.2 → 2.0.0): muda algo importante/incompatível.  npm run versao:grande
// Além disso, cada instalador gerado ganha um número de build que só sobe (build 1, 2, 3…), para diferenciar
// dois instaladores da mesma versão. Uso: node build/versao.mjs [correcao|recurso|grande|build]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkgFile = join(root, 'package.json');
const buildFile = join(root, 'build', 'numero-build.txt');
const kind = process.argv[2] ?? 'build';

if (kind === 'build') {
  const next = (Number(readFileSync(buildFile, 'utf8').trim()) || 0) + 1;
  writeFileSync(buildFile, `${next}\n`);
  console.log(`build ${next}`);
} else {
  const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
  const [major, minor, patch] = String(pkg.version).split('.').map(Number);
  const steps = { correcao: [major, minor, patch + 1], recurso: [major, minor + 1, 0], grande: [major + 1, 0, 0] };
  if (!steps[kind]) throw new Error(`Use: correcao, recurso, grande ou build (veio "${kind}")`);
  pkg.version = steps[kind].join('.');
  writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
  console.log(`versão ${pkg.version}`);
}

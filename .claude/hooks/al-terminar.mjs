// Stop: no se cierra un turno con la comprobación en rojo. Sale con 2 y Claude vuelve al trabajo,
// como mucho 3 veces por sesión y estado; después deja parar y lo dice en pantalla (sin bucle infinito).
// No repite trabajo: si nada ha cambiado desde el último verde, no hace nada; si solo hay documentación, solo busca claves.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const MAX = 3;
const raiz = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const git = (...a) =>
  execFileSync('git', ['-C', raiz, ...a], {
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
const fin = (mensaje) => {
  if (mensaje) console.log(JSON.stringify({ systemMessage: mensaje }));
  process.exit(0);
};

let entrada = {};
try {
  entrada = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  /* sin entrada: se trata como sesión anónima */
}

// Si el propio hook se rompe, no se da nada por bueno: se avisa una vez y después se deja parar.
process.on('uncaughtException', (e) => {
  const aviso = `El hook de fin de turno ha fallado (${e.message}): no se ha comprobado nada. Ejecuta scripts/check.sh.`;
  if (entrada.stop_hook_active) fin(aviso);
  console.error(aviso);
  process.exit(2);
});

const lineas = (s) => s.split('\0').filter(Boolean);
let base = 'HEAD';
try {
  base = git('merge-base', 'origin/main', 'HEAD').trim();
} catch {
  /* clon sin origin: se compara con HEAD */
}
const nuevos = lineas(git('ls-files', '-z', '--others', '--exclude-standard'));
const cambiados = [...new Set([...lineas(git('diff', '-z', '--name-only', base)), ...nuevos])];
if (!cambiados.length) fin();
const soloTextos = !cambiados.some((f) => !/\.(md|jpg|png)$/.test(f));

const h = createHash('sha256').update(git('diff', base));
for (const f of nuevos) {
  h.update(f);
  if (statSync(path.join(raiz, f), { throwIfNoEntry: false })?.isFile()) h.update(readFileSync(path.join(raiz, f)));
}
const huella = h.digest('hex');

const dir = path.resolve(raiz, git('rev-parse', '--git-dir').trim(), 'easycounts');
mkdirSync(dir, { recursive: true });
const archivo = path.join(dir, 'fin-de-turno.json');
const estado = existsSync(archivo) ? JSON.parse(readFileSync(archivo, 'utf8')) : {};
if (estado.verde === huella) fin();

const sesion = entrada.session_id ?? 'sin-sesion';
// Un turno nuevo (stop_hook_active falso) empieza la cuenta de cero.
const intentos = estado.sesion === sesion && entrada.stop_hook_active ? (estado.intentos ?? 0) : 0;
const orden = process.env.EASYCOUNTS_CHECK ?? (soloTextos ? 'scripts/secretos.sh' : 'scripts/check.sh');
const r = spawnSync('bash', [orden], { cwd: raiz, encoding: 'utf8', maxBuffer: 1 << 28 });
const salida = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim();

if (r.status === 0) {
  writeFileSync(archivo, JSON.stringify({ verde: huella }));
  fin(/VERDE PARCIAL.*/.exec(salida)?.[0]);
}
if (intentos >= MAX) {
  writeFileSync(archivo, JSON.stringify({ sesion, intentos: 0 }));
  fin(`La comprobación sigue en ROJO tras ${MAX} reintentos. Este trabajo NO está terminado.`);
}
writeFileSync(archivo, JSON.stringify({ sesion, intentos: intentos + 1 }));
console.error(
  `${orden} está en rojo (reintento ${intentos + 1} de ${MAX}). Arregla la causa, no la prueba. ` +
    `Si la prueba parece mal, para y explica la evidencia.\n\n${salida.slice(-6000)}`,
);
process.exit(2);

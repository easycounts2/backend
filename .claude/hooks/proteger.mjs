// PreToolUse: segunda barrera tras las reglas deny de settings.json. Mira la orden completa, así que
// también ve «git -C . push origin main» o «bash -c "…"», que una regla por prefijo no detecta.
// No es una frontera de seguridad (un programa puede escribir por su cuenta): lo que manda es la rama
// protegida y el CI. Sale con 2 para bloquear; Claude lee el motivo por stderr.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const raiz = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const no = (motivo) => {
  console.error(`Bloqueado: ${motivo}`);
  process.exit(2);
};

const git = (...a) => {
  try {
    return execFileSync('git', ['-C', raiz, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
};
const lista = readFileSync(path.join(raiz, 'scripts/protegidos.txt'), 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'));
const aRegex = (p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^\\s\'"]*');
/** Protegido = está en la lista y ya existe en main. Una prueba nueva se puede escribir y corregir hasta fusionarla. */
const protegido = (rel) =>
  lista.some((p) => new RegExp(`^${aRegex(p)}$`).test(rel)) && git('cat-file', '-e', `origin/main:${rel}`) !== null;

const SECRETO =
  /(^|[\s/'"=<])(\.env(?!\.example)(\.[\w.-]+)?|[\w.-]+\.(p8|p12|jks|keystore|mobileprovision)|google-services\.json|GoogleService-Info\.plist)(?=$|[\s'";|&)])/;

const ORDENES = [
  [/\bgit\b[^|;&\n]*\breset\b[^|;&\n]*--(hard|merge)/, 'descarta trabajo sin confirmar. Confirma antes en una rama.'],
  [/\bgit\b[^|;&\n]*\bclean\b[^|;&\n]*\s-\w*f/, 'borra archivos sin seguimiento.'],
  [/\bgit\b[^|;&\n]*\bcheckout\b[^|;&\n]*(\s--\s|\s\.(\s|$)|\s-f\b|--force)/, 'descarta cambios sin confirmar.'],
  [/\bgit\b[^|;&\n]*\brestore\b(?![^|;&\n]*--staged(?![^|;&\n]*--worktree))/, 'descarta cambios sin confirmar.'],
  [/\bgit\b[^|;&\n]*\bstash\s+(drop|clear)/, 'borra trabajo guardado.'],
  [
    /\bgit\b[^|;&\n]*\bbranch\b[^|;&\n]*\s(-D|--delete\s+--force|-df|-fd)\b/,
    'borra una rama sin comprobar si está fusionada.',
  ],
  [
    /\bgit\b[^|;&\n]*\bpush\b[^|;&\n]*(\s--force|\s-\w*f\b|\s\+\S|\s--delete|\s-d\s|\s--mirror|\s:\S)/,
    'reescribe o borra historia en GitHub.',
  ],
  [
    /\bgit\b[^|;&\n]*\bpush\b[^|;&\n]*[\s:/]main\b/,
    'main despliega a producción. Sube una rama y abre una petición de cambios.',
  ],
  [/\bgit\b[^|;&\n]*--no-verify/, 'salta comprobaciones.'],
  [/\bgh\b[^|;&\n]*\bpr\s+merge\b/, 'fusionar lo hace Sergio.'],
  [
    /\bgh\b[^|;&\n]*\b(release\s+(create|delete)|repo\s+(delete|edit|archive)|secret|ruleset|auth\s+token)\b/,
    'cambia GitHub fuera del código.',
  ],
  [
    /api\.github\.com[^\n]*\/(merge|merges|protection|rulesets)|\bgh\s+api\b[^\n]*\/(merge|merges|protection|rulesets)/,
    'fusionar o cambiar protecciones lo hace Sergio.',
  ],
  [/\beas(-cli)?(@[\w.]+)?\s+(submit|update|channel|branch|credentials)\b/, 'publica o toca credenciales de tienda.'],
  [
    /\beas(-cli)?(@[\w.]+)?\s+build\b[^|;&\n]*(production|--auto-submit)/,
    'compilación de tienda: necesita el OK de Sergio.',
  ],
  [
    /\bvercel(@[\w.]+)?\s+(deploy|promote|rollback|rm|remove|env|alias|domains)\b|\bvercel(@[\w.]+)?\b[^|;&\n]*--prod/,
    'despliega o cambia producción.',
  ],
  [
    /\bsupabase\b[^|;&\n]*\b(db\s+push|db\s+reset\b[^|;&\n]*--(linked|db-url)|functions\s+(deploy|delete)|secrets|migration\s+(repair|up)\b[^|;&\n]*--(linked|db-url)|config\s+push|projects\s+delete)/,
    'cambia la base de datos o los secretos de producción.',
  ],
  [/\b(gh|curl)\b[^\n]*control-aprobado/, 'esa etiqueta la pone Sergio.'],
  [/\bnpm\s+(publish|unpublish)\b/, 'publica un paquete.'],
  [/--dangerously-skip-permissions|--permission-mode[= ]bypassPermissions|disableAllHooks/, 'apaga las barreras.'],
  [/\brm\s+(-\w+\s+)*-\w*[rR]\w*\s+(-\w+\s+)*(\/|~|\$HOME|\.)\/?(\s|$)/, 'borra la carpeta entera.'],
];

/** Quita textos que no se ejecutan: mensajes de commit y cuerpos de PR. Lo demás se mira entero. */
const sinTextos = (c) =>
  c
    .replace(
      /(?<!\b(?:bash|sh|zsh|python3?|node)\b[^\n]*)<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\s|$|\))/g,
      '$3',
    )
    .replace(/(\s)(-m|--message|--body|--title)(=|\s+)("(?:[^"\\]|\\.)*"|'[^']*')/g, '$1$2');

try {
  const { tool_name: tool, tool_input: t = {} } = JSON.parse(readFileSync(0, 'utf8'));
  if (tool === 'Bash' || tool === 'PowerShell') {
    const c = sinTextos(String(t.command ?? ''));
    for (const [re, motivo] of ORDENES) if (re.test(c)) no(motivo);
    if (/\bgit\b[^|;&\n]*\bpush\b/.test(c) && git('branch', '--show-current') === 'main')
      no('estás en main y subir despliega a producción. Crea una rama.');
    if (
      SECRETO.test(c.replace(/--env-file[= ]\S+/g, '').replace(/\bcp\s+\.env\.example\s+\.env\b/g, '')) &&
      /\b(cat|less|more|head|tail|grep|rg|sed|awk|cp|mv|curl|base64|xxd|od|strings|source|type|Get-Content|tee)\b|(^|[\s;&])\.\s/.test(
        c,
      )
    )
      no('es un archivo de secretos. No se lee ni se copia.');
    for (const p of lista) {
      const r = aRegex(p);
      const escribe = new RegExp(
        `>\\s*['"]?(\\./)?${r}|\\b(sed\\s+(-\\S+\\s+)*-\\w*i|perl\\s+-\\S*i|tee|mv|cp|rm|truncate|install|dd|patch)\\b[^|;&\\n]*${r}|\\bgit\\b[^|;&\\n]*\\b(rm|mv|checkout)\\b[^|;&\\n]*${r}`,
      );
      const m = escribe.exec(c);
      if (!m) continue;
      const rel = new RegExp(r).exec(m[0])[0];
      if (protegido(rel))
        no(`${rel} decide si algo pasa. Si crees que está mal, explica la evidencia y pide decisión a Sergio.`);
    }
  } else {
    const f = t.file_path ?? t.notebook_path;
    if (f) {
      const rel = path.relative(raiz, path.resolve(raiz, f)).split(path.sep).join('/');
      if (SECRETO.test(` ${path.basename(rel)}`)) no('es un archivo de secretos.');
      if (tool !== 'Read' && protegido(rel))
        no(`${rel} decide si algo pasa. Si crees que está mal, explica la evidencia y pide decisión a Sergio.`);
    }
  }
} catch (e) {
  no(`el hook de protección ha fallado (${e.message}). Avisa a Sergio en vez de rodearlo.`);
}

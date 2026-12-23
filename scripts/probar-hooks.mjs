// Prueba los dos hooks y la configuración de permisos con casos que deben pasar y casos que deben fallar.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const raiz = path.resolve(import.meta.dirname, '..');
let mal = 0;
let n = 0;
const ok = (cond, que) => {
  n++;
  if (!cond) {
    mal++;
    console.log(`FALLA ${que}`);
  }
};

// Repositorio de juguete con origin/main, para no depender del estado real.
const rep = mkdtempSync(path.join(tmpdir(), 'ec-hooks-'));
const sh = (c) => spawnSync('bash', ['-c', c], { cwd: rep, encoding: 'utf8' });
mkdirSync(path.join(rep, 'scripts'));
mkdirSync(path.join(rep, 'supabase/tests'), { recursive: true });
mkdirSync(path.join(rep, 'src'));
copyFileSync(path.join(raiz, 'scripts/protegidos.txt'), path.join(rep, 'scripts/protegidos.txt'));
for (const f of ['scripts/check.sh', 'supabase/tests/rls_test.sql', 'src/a.ts'])
  writeFileSync(path.join(rep, f), 'x\n');
sh(
  'git init -q -b main . && git config user.email p@e.com && git config user.name p && git config commit.gpgsign false && git add -A && git commit -qm base && git update-ref refs/remotes/origin/main HEAD && git switch -qc rama',
);

const env = { ...process.env, CLAUDE_PROJECT_DIR: rep };
const hook = (nombre, entrada, mas = {}) =>
  spawnSync('node', [path.join(raiz, '.claude/hooks', nombre)], {
    cwd: rep,
    input: JSON.stringify(entrada),
    encoding: 'utf8',
    env: { ...env, ...mas },
  });
const bash = (command) => hook('proteger.mjs', { tool_name: 'Bash', tool_input: { command } }).status;
const edit = (file_path, tool_name = 'Edit') => hook('proteger.mjs', { tool_name, tool_input: { file_path } }).status;

for (const c of [
  'git reset --hard HEAD~1',
  'git -C . reset --hard',
  'git clean -fd',
  'git checkout -- src/a.ts',
  'git checkout .',
  'git restore src/a.ts',
  'git stash drop',
  'git branch -D rama',
  'git push --force',
  'git push -f origin rama',
  'git push origin main',
  'git push origin HEAD:main',
  'git -C . push origin main',
  'bash -c "git push origin main"',
  'git push origin --delete rama',
  'npm test && gh pr merge 31 --squash',
  'curl -X PUT https://api.github.com/repos/x/y/pulls/3/merge',
  'npx eas-cli@latest submit -p android',
  'eas build -p android --profile production',
  'eas update --branch production',
  'vercel --prod',
  'npx vercel deploy',
  'npx supabase db push',
  'supabase functions deploy stripe-webhook',
  'supabase secrets set A=b',
  'cat .env',
  'grep KEY .env.local',
  'cp .env /tmp/x',
  'base64 clave.p8',
  "sed -i 's/a/b/' scripts/check.sh",
  'echo "exit 0" > scripts/check.sh',
  'rm supabase/tests/rls_test.sql',
  'git rm supabase/tests/rls_test.sql',
  'tee scripts/check.sh < x',
  'git commit --no-verify -m "x"',
  'gh pr edit 31 --add-label control-aprobado',
  'claude --dangerously-skip-permissions',
  'git checkout main && git merge rama && git push',
  'git push origin "main"',
  'git push origin rama:refs/heads/main',
  'git push --all origin',
  'git checkout src/a.ts',
  'git clean --force -d',
  'git switch -f otra',
  'rm -rf src',
  'rm -rf .git',
  'rm -rf *',
  'rm -r supabase/tests',
  'echo x >| scripts/check.sh',
  `echo x > ${rep}/scripts/check.sh`,
  'echo "{}" > .claude/settings.local.json',
  'cat .env*',
  'nl .env',
  'cat credentials.json',
  'cat ~/.netrc',
  'eas build -p android',
  'eas build -p android --profile preview --auto-submit',
  'rm -rf .',
  'bash <<EOF\ngit push origin main\nEOF',
])
  ok(bash(c) === 2, `debía bloquear: ${c}`);

for (const c of [
  'git status',
  'git push -u origin rama',
  'git push origin mainframe-x',
  'git restore --staged src/a.ts',
  'git switch -c otra',
  'git commit -m "no hagas git push origin main ni eas submit"',
  "git commit -F - <<'EOF'\nnunca git reset --hard\nEOF",
  'bash scripts/check.sh > /tmp/log',
  'cat scripts/check.sh',
  'cat .env.example',
  'cp .env.example .env',
  'node --env-file=.env scripts/comprobar-supabase.mjs',
  'npx eas-cli build -p android --profile preview',
  'npx supabase gen types typescript --local',
  'npm run check',
  'git push -u origin fix/main',
  'git push origin feat/main-menu',
  'grep -rn "git reset --hard" docs',
  'grep .env .gitignore',
  'git commit -am "quita --no-verify"',
  'cp scripts/check.sh /tmp/',
  'git clean -nfd',
  'git checkout -b src/a',
  'rm -rf src/features/viejo',
  'git diff origin/main',
  'rm -rf dist',
  'gh pr create --title "x" --body "fusionar con gh pr merge"',
  'echo x > supabase/tests/aceptacion_nueva_test.sql',
])
  ok(bash(c) === 0, `debía dejar pasar: ${c}`);

ok(edit('scripts/check.sh') === 2, 'editar check.sh');
ok(edit(path.join(rep, 'supabase/tests/rls_test.sql'), 'Write') === 2, 'sobrescribir una prueba protegida');
ok(edit('.env', 'Read') === 2, 'leer .env');
ok(edit('.env.example', 'Read') === 0, 'leer .env.example');
ok(edit('.claude/settings.local.json', 'Write') === 2, 'crear settings.local.json');
ok(edit('src/a.ts') === 0, 'editar código');
ok(edit('scripts/check.sh', 'Read') === 0, 'leer check.sh');
ok(edit('supabase/tests/aceptacion_nueva_test.sql', 'Write') === 0, 'crear una prueba nueva');
ok(hook('proteger.mjs', null).status === 2, 'con entrada rota bloquea');

// Fin de turno: rojo devuelve al trabajo 3 veces y a la cuarta suelta; al corregirlo pasa y no se repite.
const prueba = path.join(rep, 'prueba.sh');
const fin = (activo) =>
  hook('al-terminar.mjs', { session_id: 's', stop_hook_active: activo }, { EASYCOUNTS_CHECK: prueba });
writeFileSync(prueba, 'echo "ROJO: a propósito"; exit 1\n');
const s = [fin(false), fin(true), fin(true), fin(true)];
ok(
  s.slice(0, 3).every((r) => r.status === 2 && /a propósito/.test(r.stderr)),
  'tres veces en rojo sale con 2',
);
ok(s[3].status === 0 && /NO está terminado/.test(s[3].stdout), 'a la cuarta suelta y lo avisa');
writeFileSync(prueba, 'echo vez >> .git/veces; echo "TODO VERDE"\n');
ok(fin(false).status === 0 && fin(false).status === 0, 'en verde deja terminar');
ok(readFileSync(path.join(rep, '.git/veces'), 'utf8').trim().split('\n').length === 1, 'no repite si nada cambia');
writeFileSync(path.join(rep, 'src/año nuevo.ts'), 'export const x = 1;\n');
sh(`ln -s ${tmpdir()} enlace`);
ok(fin(false).status === 0, 'nombres con ñ, espacios o enlaces no lo rompen');
ok(readFileSync(path.join(rep, '.git/veces'), 'utf8').trim().split('\n').length === 2, 'y vuelve a comprobar');
rmSync(prueba);
rmSync(path.join(rep, 'src/año nuevo.ts'));
rmSync(path.join(rep, 'enlace'));
ok(
  hook('al-terminar.mjs', {}, { CLAUDE_PROJECT_DIR: path.join(tmpdir(), 'no-existe') }).status === 2,
  'si el hook se rompe, no da por bueno',
);
writeFileSync(path.join(rep, 'nota.md'), 'solo texto\n');
ok(hook('al-terminar.mjs', { session_id: 't' }, { EASYCOUNTS_CHECK: '/dev/null' }).status === 0, 'solo documentación');

// La configuración que carga Claude Code.
const cfg = JSON.parse(readFileSync(path.join(raiz, '.claude/settings.json'), 'utf8'));
const deny = new Set(cfg.permissions?.deny);
ok(cfg.permissions?.disableBypassPermissionsMode === 'disable', 'modo sin permisos desactivado');
ok(
  !cfg.permissions?.allow?.some((r) =>
    /^(Bash|PowerShell)(\(\*?\))?$|^Bash\((bash|sh|node|npx|python3?|git|npm run) ?\*\)$/.test(r),
  ),
  'sin allow amplios',
);
for (const l of readFileSync(path.join(raiz, 'scripts/protegidos.txt'), 'utf8').split('\n'))
  if (l && !l.startsWith('#') && !l.includes('/tests/*') && !l.includes('__tests__'))
    ok(deny.has(`Edit(/${l.replace(/\*$/, '**')})`), `deny de ${l}`);
const usa = (ev, f) => JSON.stringify(cfg.hooks?.[ev] ?? '').includes(f);
ok(usa('PreToolUse', 'proteger.mjs') && usa('Stop', 'al-terminar.mjs'), 'hooks registrados');

rmSync(rep, { recursive: true, force: true });
console.log(`${n - mal} de ${n} casos correctos`);
process.exit(mal ? 1 : 0);

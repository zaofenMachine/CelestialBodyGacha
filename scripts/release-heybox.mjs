import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = new URL('../', import.meta.url);

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} stopped (${result.signal ?? result.status}).`);
}

function release() {
  const { values } = parseArgs({
    options: {
      'dry-run': { type: 'boolean' },
      'auto-publish': { type: 'boolean' },
      'release-note': { type: 'string' },
    },
  });
  const dryRun = values['dry-run'];
  const autoPublish = Boolean(values['auto-publish']);
  const note = values['release-note']?.trim();
  if (!dryRun && !note) throw new Error('Supply --release-note "<text>" to submit, or --dry-run to validate locally.');

  // Windows needs cmd.exe for npm.cmd. Only these fixed npm arguments enter the shell.
  const [npm, ...prefix] = process.platform === 'win32' ? ['cmd.exe', '/d', '/c', 'npm.cmd'] : ['npm'];
  for (const step of ['typecheck', 'test', 'build', 'build:web', 'test:heybox']) {
    const flags = step === 'test:heybox' ? ['--ignore-scripts'] : []; // Use the two builds just validated.
    run(npm, [...prefix, ...flags, 'run', step]);
  }
  if (dryRun) {
    console.log('Heybox dry run passed. All checks completed locally.');
    return;
  }

  // Invoke the public npm bin directly so release notes never pass through a shell.
  const sdk = new URL('node_modules/@heybox/hb-sdk/', root);
  const { bin } = JSON.parse(readFileSync(new URL('package.json', sdk), 'utf8'));
  const cli = fileURLToPath(new URL(bin['hb-sdk'], sdk));
  // A note beginning with a flag must also be unambiguous to the SDK's argument parser.
  const noteArgument = note.startsWith('--') ? ' ' + note : note;
  const publishFlag = autoPublish ? '--auto-publish' : '--no-auto-publish';
  run(process.execPath, [cli, 'remote', 'deploy', '--release-note', noteArgument, publishFlag]);
}

try {
  release();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

'use strict';

const path = require('node:path');
const { parseArgs } = require('node:util');

async function main(args) {
  const { values, positionals } = parseArgs({
    args, allowPositionals: true, options: {
      'google-oauth-client': { type: 'string' },
      title: { type: 'string' },
      help: { type: 'boolean', short: 'h' }
    }
  });
  const usage = 'Usage: node scripts\\create-program-guide-sheet.js YYYY --google-oauth-client PATH [--title TITLE]';
  if (values.help) {
    console.log(usage);
    return;
  }
  const [year] = positionals;
  if (positionals.length !== 1 || !/^[1-9]\d{3}$/.test(year)) throw new Error(usage);
  const output = path.resolve(__dirname, '..', year, 'util2', 'config.json');
  const { runCli } = require('konopas-tools/create-sheet.js');
  await runCli([
    '--title', values.title ?? `SBI ${year} Program Guide`,
    '--output', output, '--time-zone', 'America/Indiana/Indianapolis',
    ...(values['google-oauth-client'] === undefined ? [] : ['--google-oauth-client', values['google-oauth-client']])
  ]);
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

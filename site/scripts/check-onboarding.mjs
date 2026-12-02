import { readFile } from 'node:fs/promises';

// These are the public entry points promised by the README and homepage.
const dist = new URL('../dist/', import.meta.url);
const routes = [
  ['/', ['href="/manual/02-getting-started/"']],
  ['/manual/02-getting-started/', [
    '/docs/guides/try-in-a-vm/',
    '/docs/quickstart/',
    '/docs/guides/installation/',
  ]],
  ['/docs/guides/try-in-a-vm/', []],
  ['/docs/quickstart/', ['id="add-marchyo-to-your-host"', 'id="build-and-test"']],
  ['/docs/guides/installation/', ['/docs/quickstart/#build-and-test']],
  ['/docs/guides/workstation-template/', []],
  ['/docs/introduction/', []],
];

function requireText(location, text, expected) {
  if (!text.includes(expected)) {
    throw new Error(location + ' is missing ' + expected);
  }
}

for (const [route, required] of routes) {
  const html = await readFile(new URL(route.slice(1) + 'index.html', dist), 'utf8');
  for (const text of required) requireText(route, html, text);
}

const redirects = (await readFile(new URL('_redirects', dist), 'utf8')).split(/\r?\n/);
for (const source of ['/docs', '/docs/']) {
  const rule = redirects.find((line) => line.trim().split(/\s+/)[0] === source);
  if (rule?.trim().split(/\s+/).join(' ') !== source + ' /docs/introduction/ 301') {
    throw new Error('Missing or invalid documentation redirect for ' + source);
  }
}

const template = new URL('../../templates/workstation/', import.meta.url);
const flake = await readFile(new URL('flake.nix', template), 'utf8');
const config = await readFile(new URL('configuration.nix', template), 'utf8');
requireText('workstation flake', flake, 'nixosConfigurations.workstation');
requireText('workstation flake', flake, './configuration.nix');
requireText('workstation configuration', config, './hardware-configuration.nix');

console.log('Marchyo onboarding routes, redirects, and template source passed.');

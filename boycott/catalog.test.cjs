// Run with node --test boycott/catalog.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = ['catalog.js', 'extension.js'].map(file =>
  fs.readFileSync(path.join(__dirname, file), 'utf8')).join('\n');
const { companies, sites, buildExtension } = vm.runInNewContext(
  source + '\n({ companies, sites, buildExtension })', { Blob, TextEncoder }
);

test('every site can be independently enabled in the same extension', () => {
  assert.equal(new Set(sites.map(s => s.id)).size, sites.length);
  const domains = sites.flatMap(s => s.domains);
  for (const host of domains) {
    assert.match(host, /^([a-z0-9-]+\.)+[a-z]+$/);
    assert.equal(domains.filter(d => d === host || host.endsWith('.' + d)).length, 1, host);
  }
});

test('personal control is distinct from a founder’s minority investment', () => {
  const holdings = name => companies.filter(c => c.owner?.includes(name))
    .flatMap(company => company.sites.flatMap(site => site.domains));
  assert.ok(holdings('Bezos').includes('washingtonpost.com'));
  assert.ok(holdings('Bezos').includes('blueorigin.com'));
  assert.ok(!holdings('Bezos').includes('amazon.com'));
  assert.ok(holdings('Musk').includes('x.com'));
  assert.ok(holdings('Musk').includes('grok.com'));
});

async function unpack(selected) {
  const bytes = Buffer.from(await buildExtension(companies, selected).arrayBuffer());
  const files = new Map();
  // The generator writes uncompressed local records with sizes in their headers.
  let offset = 0;
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    const name = offset + 30;
    const data = name + bytes.readUInt16LE(offset + 26);
    const end = data + bytes.readUInt32LE(offset + 18);
    files.set(bytes.toString('utf8', name, data), bytes.toString('utf8', data, end));
    offset = end;
  }
  const manifest = JSON.parse(files.get('manifest.json'));
  assert.deepEqual(manifest.permissions, ['declarativeNetRequest']);
  return files;
}

test('the installed rule covers exactly the chosen domains, including select all', async () => {
  for (const ids of [[], ['alphabet-youtube', 'amazon-twitch'], sites.map(site => site.id)]) {
    const selected = new Set(ids);
    const files = await unpack(selected);
    const domains = JSON.parse(files.get('domains.json'));
    for (const site of sites) assert.deepEqual(domains[site.id], [...site.domains]);

    let listener;
    const updates = [];
    const chrome = {
      runtime: { onInstalled: { addListener: handler => { listener = handler; } } },
      declarativeNetRequest: { updateDynamicRules: update => updates.push(JSON.parse(JSON.stringify(update))) }
    };
    const context = vm.createContext({ chrome, importScripts: name => vm.runInContext(files.get(name), context) });
    vm.runInContext(files.get('install.js'), context);
    listener({ reason: 'install' });
    listener({ reason: 'update' });
    const hosts = [...sites.filter(site => selected.has(site.id)).flatMap(site => site.domains)];
    assert.deepEqual(updates, [{
      removeRuleIds: [1],
      addRules: hosts.length ? [{
        id: 1, action: { type: 'block' },
        condition: { requestDomains: hosts, resourceTypes: ['main_frame'] }
      }] : []
    }]);
  }
});

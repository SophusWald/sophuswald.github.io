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
  // Chrome allows 50 simultaneously enabled static rulesets.
  assert.ok(sites.length <= 50);
  assert.equal(new Set(sites.map(s => s.id)).size, sites.length);
  const domains = sites.flatMap(s => s.domains);
  for (const host of domains) {
    assert.match(host, /^([a-z0-9-]+\.)+[a-z]+$/);
    assert.equal(domains.filter(d => d === host || host.endsWith('.' + d)).length, 1, host);
  }
});

test('download includes only the chosen services as enabled main-frame blocks', async () => {
  const selected = new Set(['alphabet-youtube', 'amazon-twitch']);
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
  const rulesets = manifest.declarative_net_request.rule_resources;
  assert.equal(rulesets.length, sites.length);
  assert.deepEqual(new Set(rulesets.filter(r => r.enabled).map(r => r.id)), selected);
  for (const site of sites) {
    const resource = rulesets.find(r => r.id === site.id);
    const rules = JSON.parse(files.get(resource.path));
    assert.deepEqual(rules, [{
      id: 1, action: { type: 'block' },
      condition: { requestDomains: [...site.domains], resourceTypes: ['main_frame'] }
    }]);
  }
});

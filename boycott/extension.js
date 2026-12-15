// Package the initial choices as static Manifest V3 rules. The toolbar popup
// changes enabled rulesets locally, without a background worker or host access.
function buildExtension(companies, selected) {
  const resources = [];
  const files = {};
  let menu = '';
  for (const company of companies) {
    let entries = '';
    for (const { id, name, domains } of company.sites) {
      const path = 'rules/' + id + '.json';
      resources.push({ id, path, enabled: selected.has(id) });
      files[path] = JSON.stringify([{
        id: 1, action: { type: 'block' },
        condition: { requestDomains: domains, resourceTypes: ['main_frame'] }
      }], null, 2);
      entries += `<label><input type="checkbox" value="${id}"><span>${name}<small>${domains.join(', ')}</small></span></label>`;
    }
    menu += `<section><input type="checkbox" aria-label="Block all ${company.name} services">
      <details><summary>${company.name}</summary>${entries}</details></section>`;
  }
  files['manifest.json'] = JSON.stringify({
    manifest_version: 3, name: 'Boycott', version: '1.0.0', minimum_chrome_version: '120',
    description: 'Block visits to selected tech and media sites by company or service.',
    permissions: ['declarativeNetRequest'],
    action: { default_popup: 'popup.html' },
    declarative_net_request: { rule_resources: resources }
  }, null, 2);
  files['popup.html'] = `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Boycott</title>
<style>
body { font: 14px system-ui; width: 310px; margin: 16px; color: #14161c; background: #fafaf6 }
h1 { color: #264cff; margin: 0; letter-spacing: -1px }
p, small { color: #555d73 }
section, label { display: flex; align-items: start; gap: 9px; padding: 9px 0 }
section { border-top: 1px solid #ddd }
details { flex: 1 }
summary, label, input { cursor: pointer }
summary { font-weight: 600 }
small { display: block; overflow-wrap: anywhere }
input { margin: 2px; width: 16px; height: 16px; accent-color: #264cff }
</style>
<h1>Boycott</h1><p>Checked sites and their subdomains are blocked on new visits. Expand a company to edit its services.</p>
<main inert>${menu}</main><p role="status"></p>
<script src="popup.js"></script></html>`;
  files['popup.js'] = '(' + popup.toString() + ')();';
  return zipTextFiles(files);
}

// This function runs only in the installed extension.
function popup() {
  const api = chrome.declarativeNetRequest;
  const menu = document.querySelector('main');
  const status = document.querySelector('[role=status]');
  async function refresh() {
    const enabled = await api.getEnabledRulesets();
    for (const group of menu.querySelectorAll('section')) {
      const [parent, ...children] = group.querySelectorAll('input');
      for (const input of children) input.checked = enabled.includes(input.value);
      parent.checked = children.every(input => input.checked);
      parent.indeterminate = !parent.checked && children.some(input => input.checked);
    }
    menu.inert = false;
  }
  menu.onchange = async event => {
    const input = event.target;
    const ids = input.hasAttribute('value') ? [input.value] :
      Array.from(input.parentElement.querySelectorAll('input[value]'), child => child.value);
    menu.inert = true;
    status.textContent = '';
    try {
      await api.updateEnabledRulesets(input.checked ? { enableRulesetIds: ids } : { disableRulesetIds: ids });
    } catch {
      status.textContent = 'Could not change the list. Please try again.';
    }
    await refresh();
  };
  refresh().catch(() => { status.textContent = 'Could not load the installed rules.'; });
}

// Minimal ZIP store format for small UTF-8 files. Keep all generation offline.
function zipTextFiles(files) {
  const encoder = new TextEncoder();
  const body = [], directory = [];
  let offset = 0, size = 0;
  function number(n, bytes = 2) {
    return Uint8Array.from({ length: bytes }, (_, i) => n >>> (8 * i));
  }
  for (const [path, text] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = encoder.encode(text);
    let crc = -1;
    for (const byte of data) {
      crc ^= byte;
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    // Version, UTF-8, store, DOS time/date, checksum, sizes, name and extra lengths.
    const fields = [number(20), number(0x800), number(0), number(0), number(33),
      number(~crc, 4), number(data.length, 4), number(data.length, 4), number(name.length), number(0)];
    body.push(number(0x04034b50, 4), ...fields, name, data);
    directory.push(number(0x02014b50, 4), number(20), ...fields, new Uint8Array(10), number(offset, 4), name);
    offset += 30 + name.length + data.length;
    size += 46 + name.length;
  }
  const count = number(Object.keys(files).length);
  return new Blob([...body, ...directory, number(0x06054b50, 4), number(0, 4), count, count,
    number(size, 4), number(offset, 4), number(0)], { type: 'application/zip' });
}

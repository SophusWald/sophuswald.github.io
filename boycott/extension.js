// One dynamic rule covers all chosen domains. The install worker only seeds
// the initial list. Subsequent toolbar changes persist in the browser.
function buildExtension(companies, selected) {
  const files = {};
  const domains = {};
  let menu = '';
  for (const company of companies) {
    let entries = '';
    for (const site of company.sites) {
      domains[site.id] = site.domains;
      entries += `<label><input type="checkbox" value="${site.id}"><span>${site.name}<small>${site.domains.join(', ')}</small></span></label>`;
    }
    const subtitle = company.owner === company.name ? company.preview : company.owner;
    const owner = subtitle ? `<small class="owner">${subtitle}</small>` : '';
    menu += `<section><input type="checkbox" aria-label="Block all ${company.name} services">
      <details><summary>${company.name}${owner}</summary>${entries}</details></section>`;
  }
  files['manifest.json'] = JSON.stringify({
    manifest_version: 3, name: 'Boycott', version: '1.2.0', minimum_chrome_version: '120',
    description: 'Block visits to selected tech and media sites by company, owner or service.',
    permissions: ['declarativeNetRequest'],
    action: { default_popup: 'popup.html' },
    background: { service_worker: 'install.js' }
  }, null, 2);
  files['domains.json'] = JSON.stringify(domains, null, 2);
  const initial = Object.keys(domains).filter(id => selected.has(id)).flatMap(id => domains[id]);
  files['rules.js'] = applyDomains.toString();
  files['install.js'] = `importScripts('rules.js');
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') applyDomains(${JSON.stringify(initial)});
});`;
  files['popup.html'] = `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Boycott</title>
<style>
body { font: 14px system-ui; width: 310px; margin: 16px; color: #273336 }
h1 { font-size: 20px; margin: 0 }
p, small { color: #566466 }
section, label { display: flex; align-items: start; gap: 9px; padding: 9px 0 }
section { border-top: 1px solid #ddd }
details { flex: 1 }
summary, label, input, button { cursor: pointer }
button { color: #39625b; background: none; border: none; padding: 8px 0; font: inherit; font-weight: 600 }
summary { font-weight: 600 }
small { display: block; overflow-wrap: anywhere; font-weight: 400 }
input { margin: 2px; width: 16px; height: 16px; accent-color: #39625b }
input[type=search] { box-sizing: border-box; width: 100%; height: 34px; margin: 0 0 8px; padding: 5px }
[hidden] { display: none }
</style>
<h1>Boycott</h1><p>Checked sites and their subdomains are blocked on new visits. Expand a group to edit its services.</p>
<input type="search" placeholder="Search companies, owners or services" aria-label="Search companies, owners or services">
<label><input type="checkbox" id="owners">Individual owners only</label>
<main inert><button hidden id="matches"></button>${menu}</main><p role="status"></p>
<script src="rules.js"></script><script src="popup.js"></script></html>`;
  files['popup.js'] = '(' + popup.toString() + ')();';
  return zipTextFiles(files);
}

// These functions run only inside the extension.
function applyDomains(domains) {
  const rule = {
    id: 1, action: { type: 'block' },
    condition: { requestDomains: domains, resourceTypes: ['main_frame'] }
  };
  return chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [1], addRules: domains.length ? [rule] : []
  });
}

function popup() {
  const menu = document.querySelector('main');
  const status = document.querySelector('[role=status]');
  const search = document.querySelector('input[type=search]');
  const groups = menu.querySelectorAll('section');
  let domains;
  const owners = document.querySelector('#owners');
  const matches = document.querySelector('#matches');
  function updateMatches() {
    const shown = menu.querySelectorAll('section:not([hidden])');
    matches.hidden = shown.length < 2 || (!owners.checked && !search.value.trim());
    const all = [...shown].every(group => group.querySelector('input').checked);
    matches.textContent = (all ? 'Unblock' : 'Block') + ' all ' + shown.length + ' matching groups';
  }
  matches.onclick = () => {
    const shown = menu.querySelectorAll('section:not([hidden]) input[value]');
    const checked = ![...shown].every(input => input.checked);
    for (const input of shown) input.checked = checked;
    save();
  };
  search.oninput = owners.onchange = () => {
    const query = search.value.toLowerCase().trim();
    for (const group of groups) {
      group.hidden = (owners.checked && !group.querySelector('.owner')) ||
        !group.textContent.toLowerCase().includes(query);
    }
    updateMatches();
    status.textContent = menu.querySelector('section:not([hidden])') ? '' : 'No matches';
  };

  async function refresh() {
    const [rule] = await chrome.declarativeNetRequest.getDynamicRules();
    const enabled = new Set(rule?.condition.requestDomains);
    for (const group of groups) {
      const [parent, ...children] = group.querySelectorAll('input');
      for (const input of children) input.checked = domains[input.value].every(d => enabled.has(d));
      parent.checked = children.every(input => input.checked);
      parent.indeterminate = !parent.checked && children.some(input => input.checked);
    }
    updateMatches();
    menu.inert = false;
  }
  menu.onchange = event => {
    const input = event.target;
    if (!input.hasAttribute('value')) {
      for (const child of input.parentElement.querySelectorAll('input[value]')) child.checked = input.checked;
    }
    save();
  };
  async function save() {
    menu.inert = true;
    status.textContent = '';
    try {
      const chosen = [...menu.querySelectorAll('input[value]:checked')];
      await applyDomains(chosen.flatMap(child => domains[child.value]));
    } catch {
      status.textContent = 'Could not change the list. Please try again.';
    }
    await refresh();
  }
  fetch('domains.json').then(response => response.json()).then(data => {
    domains = data;
    return refresh();
  }).catch(() => { status.textContent = 'Could not load the installed rules.'; });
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

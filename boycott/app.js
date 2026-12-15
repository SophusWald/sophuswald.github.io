const $ = selector => document.querySelector(selector);
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;
const storageKey = 'boycott.services.v1';
const selected = new Set();
const isSelected = site => selected.has(site.id);
const domains = () => sites.filter(isSelected).flatMap(site => site.domains);
const count = (n, singular, plural = singular + 's') => n + ' ' + (n === 1 ? singular : plural);

try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (Array.isArray(saved)) {
    for (const site of sites) if (saved.includes(site.id)) selected.add(site.id);
  }
} catch {
  $('#privacy').textContent = 'Choices last until this page closes.';
}

function choose(group, checked) {
  for (const site of group) {
    if (checked) selected.add(site.id);
    else selected.delete(site.id);
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify([...selected]));
  } catch {
    $('#privacy').textContent = 'Choices last until this page closes.';
  }
  refresh();
}

function companyRow(company) {
  const { name, id, sites } = company;
  const row = document.createElement('div');
  row.className = 'company';
  const preview = company.preview || sites.slice(0, 4).map(site => site.name).join(', ');
  row.innerHTML = `
    <div class="row">
      <button class="info" aria-expanded="false" aria-controls="details-${id}">
        <span class="text"><strong>${name}</strong>${company.owner && company.owner !== name ? `<span class="owner">${company.owner}</span>` : ''}<small>${preview}${sites.length > 4 ? '…' : ''}</small></span>
        <span class="expand"><span>${count(sites.flatMap(s => s.domains).length, 'domain')}</span>${icon('down')}</span>
      </button>
      <input class="switch" type="checkbox" aria-label="Block all ${name} services">
    </div>
    <div class="details" id="details-${id}" hidden>
      ${company.note ? `<p>${company.note}</p>` : ''}
      ${sites.map(site => `<label><input type="checkbox" id="site-${site.id}"><span>${site.name}<small>${site.domains.join(', ')}</small></span></label>`).join('')}
      <a class="link" href="${company.source}" target="_blank" rel="noreferrer">Ownership source ${icon('arrow')}</a>
      ${company.contextSource ? `<a class="link" href="${company.contextSource}" target="_blank" rel="noreferrer">More context ${icon('arrow')}</a>` : ''}
    </div>`;
  const button = row.querySelector('.info');
  const details = row.querySelector('.details');
  button.onclick = () => {
    details.hidden = !details.hidden;
    button.setAttribute('aria-expanded', String(!details.hidden));
  };
  const toggle = row.querySelector('.switch');
  toggle.onchange = () => choose(sites, toggle.checked);
  $('#companies').append(row);
  for (const site of sites) {
    const input = $('#site-' + site.id);
    input.onchange = () => choose([site], input.checked);
  }
  return { company, row, toggle };
}

const rows = companies.map(companyRow);
let visibleSites = sites;
let summaryVisible = false;

function refresh() {
  $('#picks').replaceChildren();
  let n = 0;
  for (const { company, toggle } of rows) {
    const included = company.sites.filter(isSelected);
    toggle.checked = included.length === company.sites.length;
    toggle.indeterminate = included.length > 0 && !toggle.checked;
    for (const site of company.sites) $('#site-' + site.id).checked = isSelected(site);
    if (!included.length) continue;
    n++;
    const tag = document.createElement('button');
    tag.textContent = company.name + (toggle.indeterminate ? ' (' + included.length + ')' : '') + ' ×';
    tag.setAttribute('aria-label', 'Remove ' + company.name);
    tag.onclick = () => choose(company.sites, false);
    $('#picks').append(tag);
  }
  const d = domains().length;
  $('#total').textContent = n;
  $('#company-label').textContent = n === 1 ? 'Group' : 'Groups';
  $('#domains').textContent = d;
  $('#domain-label').textContent = d === 1 ? 'Domain' : 'Domains';
  $('#clear').disabled = !n;
  $('.mobile-summary').textContent = 'View blocklist · ' + count(d, 'domain') + ' ↓';
  $('.mobile-summary').hidden = !n || summaryVisible;
  $('#select').textContent = visibleSites.every(isSelected) ? 'Deselect all' : 'Select all';
}

function filter() {
  const query = $('#search').value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
  const category = $('#category').value;
  const visible = [];
  for (const { company, row } of rows) {
    const terms = [company.name, company.owner || '', ...company.sites.flatMap(s => [s.name, ...s.domains])];
    const matchesCategory = category === 'owners' ? !!company.owner : !category || company.categories.includes(category);
    row.hidden = !matchesCategory ||
      !terms.some(term => term.toLowerCase().includes(query) || query.endsWith('.' + term) && term.includes('.'));
    if (!row.hidden) visible.push(company);
  }
  $('#owner-help').hidden = category !== 'owners' || !visible.length;
  visibleSites = visible.flatMap(company => company.sites);
  $('#count').textContent = visible.length;
  $('#empty').hidden = visible.length > 0;
  $('#select').hidden = !visible.length;
  refresh();
}

$('#search').oninput = $('#category').onchange = filter;
$('#reset').onclick = () => {
  $('#search').value = $('#category').value = '';
  filter();
};
$('#select').onclick = () => choose(visibleSites, !visibleSites.every(isSelected));
$('#clear').onclick = () => choose(sites, false);
const narrow = matchMedia('(max-width: 640px)');
function updatePlaceholder() {
  $('#search').placeholder = narrow.matches ? 'Search…' : 'Search companies, owners or services…';
}
narrow.addEventListener('change', updatePlaceholder);
updatePlaceholder();
filter();

new IntersectionObserver(([entry]) => {
  summaryVisible = entry.boundingClientRect.top < window.innerHeight;
  $('.mobile-summary').hidden = !selected.size || summaryVisible;
}).observe($('#summary'));

function prepareExport() {
  const format = $('#format').value;
  const rules = {
    ubo: ['Paste these into My filters in uBlock Origin and apply changes. These rules cover direct visits and subdomains.', domain => '||' + domain + '^$document'],
    text: ['One domain per line. Subdomain matching depends on the blocker you use.', domain => domain],
    hosts: ['Hosts entries affect all apps and match exact names only. Common www addresses are included.', domain => '0.0.0.0 ' + domain + '\n0.0.0.0 www.' + domain]
  };
  const [hint, line] = rules[format];
  $('#hint').textContent = hint;
  $('textarea').value = domains().map(line).join('\n') + '\n';
  $('#copy').textContent = 'Copy';
}

function download(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

$('#format').onchange = prepareExport;
$('#save').onclick = () => download(new Blob([$('textarea').value], { type: 'text/plain' }), 'boycott-' + $('#format').value + '.txt');
$('#copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('textarea').value);
    $('#copy').textContent = 'Copied!';
  } catch {
    $('textarea').select();
    $('#copy').textContent = 'Copy manually';
  }
};
$('#zip').onclick = () => download(buildExtension(companies, selected), 'boycott.zip');

for (const button of document.querySelectorAll('[data-dialog]')) {
  const dialog = $('#' + button.dataset.dialog);
  const close = document.createElement('button');
  close.className = 'close';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Close');
  close.onclick = () => dialog.close();
  dialog.prepend(close);
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  };
  button.onclick = () => {
    const size = count(domains().length, 'domain');
    $('#install-info').textContent = selected.size
      ? `Your download will block visits to ${size} and their subdomains. You can adjust the list after installation.`
      : 'No sites selected yet. Choose companies here first or start with an empty list and choose in the extension.';
    $('#formats').hidden = !selected.size;
    $('#export-info').textContent = selected.size ? `Your list includes ${size}.` : 'Select a company or service to create a list first.';
    if (dialog.id === 'export') prepareExport();
    dialog.showModal();
  };
}

function updateNav() {
  const current = location.hash === '#alternatives' ? '#alternatives' : '#blocklist';
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === current) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', updateNav);
updateNav();

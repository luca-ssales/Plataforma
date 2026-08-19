import { subscribeToCollection, createDocument, updateDocument, deleteDocument } from './firestore.js';
import { formatCurrency, formatDate, daysUntil, escapeHTML, showToast, openModal, closeModal } from './utils.js';

let allDomains = [];
let allHostings = [];
let allClients = [];
let unsubscribeDomains = null;
let unsubscribeHosting = null;

export function initDomains() {
  cleanupDomains();

  subscribeToCollection('clients', (data) => {
    allClients = data;
    populateDomainAndHostingClientSelects();
    renderDomainsAndHosting();
  });

  unsubscribeDomains = subscribeToCollection('domains', (data) => {
    allDomains = data;
    renderDomainsAndHosting();
  });

  unsubscribeHosting = subscribeToCollection('hosting', (data) => {
    allHostings = data;
    renderDomainsAndHosting();
  });

  initDomainAndHostingFormHandlers();
}

export function cleanupDomains() {
  if (typeof unsubscribeDomains === 'function') unsubscribeDomains();
  if (typeof unsubscribeHosting === 'function') unsubscribeHosting();
}

function populateDomainAndHostingClientSelects() {
  const domainSelect = document.getElementById('domain-client-id');
  const hostingSelect = document.getElementById('hosting-client-id');

  const options = '<option value="">Selecione o Cliente</option>' +
    allClients.map(c => `<option value="${c.id}">${escapeHTML(c.companyName)}</option>`).join('');

  if (domainSelect) {
    const cur = domainSelect.value;
    domainSelect.innerHTML = options;
    if (cur) domainSelect.value = cur;
  }

  if (hostingSelect) {
    const cur = hostingSelect.value;
    hostingSelect.innerHTML = options;
    if (cur) hostingSelect.value = cur;
  }
}

function renderDomainsAndHosting() {
  renderDomainsGrid();
  renderHostingGrid();
}

function renderDomainsGrid() {
  const container = document.getElementById('domains-grid-container');
  if (!container) return;

  const clientMap = new Map(allClients.map(c => [c.id, c.companyName]));

  if (allDomains.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-8 text-center text-outline bg-surface-container rounded-xl border border-outline-variant">
        <span class="material-symbols-outlined text-3xl mb-1 text-outline-variant">language</span>
        <p class="text-sm">Nenhum domínio cadastrado.</p>
        <button onclick="window.openNewDomainModal()" class="mt-2 text-xs text-primary hover:underline">Adicionar domínio</button>
      </div>
    `;
    return;
  }

  container.innerHTML = allDomains.map(d => {
    const clientName = clientMap.get(d.clientId) || 'Cliente Geral';
    const daysLeft = daysUntil(d.renewalDate);

    let alertClass = 'bg-secondary/10 text-secondary border-secondary/20';
    let alertText = `${daysLeft} dias restantes`;
    if (daysLeft !== null && daysLeft <= 1) {
      alertClass = 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse';
      alertText = 'VENCE HOJE / AMANHÃ!';
    } else if (daysLeft !== null && daysLeft <= 7) {
      alertClass = 'bg-rose-500/10 text-rose-400 border-rose-500/20';
      alertText = `Alerta: ${daysLeft} dias`;
    } else if (daysLeft !== null && daysLeft <= 30) {
      alertClass = 'bg-amber-500/10 text-amber-400 border-amber-500/20';
      alertText = `Atenção: ${daysLeft} dias`;
    }

    return `
      <div class="bg-surface-container border border-outline-variant rounded-xl p-5 hover:border-outline transition-all flex flex-col justify-between group">
        <div>
          <div class="flex justify-between items-start mb-2">
            <span class="font-mono-md text-base font-bold text-primary flex items-center gap-1.5 truncate">
              <span class="material-symbols-outlined text-[18px]">language</span>
              ${escapeHTML(d.domain)}
            </span>
            <span class="px-2 py-0.5 rounded text-[11px] font-semibold border ${alertClass} shrink-0">
              ${alertText}
            </span>
          </div>

          <p class="text-xs text-outline flex items-center gap-1">
            <span class="material-symbols-outlined text-[14px]">corporate_fare</span>
            ${escapeHTML(clientName)}
          </p>

          <div class="grid grid-cols-2 gap-2 text-xs pt-3 mt-3 border-t border-outline-variant/30 text-on-surface">
            <div><span class="text-outline">Registrador:</span> ${escapeHTML(d.registrar || 'Registro.br')}</div>
            <div><span class="text-outline">Custo:</span> ${formatCurrency(d.annualCost)}/ano</div>
            <div><span class="text-outline">Renovação:</span> ${formatDate(d.renewalDate)}</div>
            <div><span class="text-outline">Status:</span> <strong class="text-secondary">${escapeHTML(d.status || 'Ativo')}</strong></div>
          </div>

          ${d.dnsNotes ? `
            <div class="mt-3 bg-surface-container-low p-2 rounded text-[11px] font-mono-md text-outline truncate">
              ${escapeHTML(d.dnsNotes)}
            </div>
          ` : ''}
        </div>

        <div class="mt-4 pt-3 border-t border-outline-variant/30 flex justify-end gap-1 text-xs">
          <button onclick="window.editDomainModal('${d.id}')" class="p-1 text-outline hover:text-on-surface rounded hover:bg-surface-container-high" title="Editar">
            <span class="material-symbols-outlined text-[18px]">edit</span>
          </button>
          <button onclick="window.deleteDomainConfirm('${d.id}', '${escapeHTML(d.domain)}')" class="p-1 text-outline hover:text-rose-400 rounded hover:bg-surface-container-high" title="Excluir">
            <span class="material-symbols-outlined text-[18px]">delete</span>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function renderHostingGrid() {
  const container = document.getElementById('hosting-grid-container');
  if (!container) return;

  const clientMap = new Map(allClients.map(c => [c.id, c.companyName]));

  if (allHostings.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-8 text-center text-outline bg-surface-container rounded-xl border border-outline-variant">
        <span class="material-symbols-outlined text-3xl mb-1 text-outline-variant">dns</span>
        <p class="text-sm">Nenhuma hospedagem cadastrada.</p>
        <button onclick="window.openNewHostingModal()" class="mt-2 text-xs text-primary hover:underline">Adicionar hospedagem</button>
      </div>
    `;
    return;
  }

  container.innerHTML = allHostings.map(h => {
    const clientName = clientMap.get(h.clientId) || 'Cliente Geral';

    return `
      <div class="bg-surface-container border border-outline-variant rounded-xl p-5 hover:border-outline transition-all flex flex-col justify-between group">
        <div>
          <div class="flex justify-between items-start mb-2">
            <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
              ${escapeHTML(h.provider)}
            </span>
            <span class="text-xs text-outline">${escapeHTML(h.plan || 'Plano Padrão')}</span>
          </div>

          <h4 class="text-sm font-semibold text-on-surface mt-1">${escapeHTML(clientName)}</h4>

          <div class="space-y-1.5 text-xs mt-3 pt-3 border-t border-outline-variant/30 text-on-surface">
            ${h.siteUrl ? `<div class="truncate"><span class="text-outline">Site:</span> <a href="${h.siteUrl}" target="_blank" class="text-primary hover:underline">${escapeHTML(h.siteUrl)}</a></div>` : ''}
            ${h.repositoryUrl ? `<div class="truncate"><span class="text-outline">Git:</span> <a href="${h.repositoryUrl}" target="_blank" class="text-outline hover:text-on-surface">${escapeHTML(h.repositoryUrl)}</a></div>` : ''}
            <div><span class="text-outline">Custo:</span> ${formatCurrency(h.cost)}</div>
          </div>
        </div>

        <div class="mt-4 pt-3 border-t border-outline-variant/30 flex justify-end gap-1 text-xs">
          <button onclick="window.editHostingModal('${h.id}')" class="p-1 text-outline hover:text-on-surface rounded hover:bg-surface-container-high" title="Editar">
            <span class="material-symbols-outlined text-[18px]">edit</span>
          </button>
          <button onclick="window.deleteHostingConfirm('${h.id}', '${escapeHTML(h.provider)}')" class="p-1 text-outline hover:text-rose-400 rounded hover:bg-surface-container-high" title="Excluir">
            <span class="material-symbols-outlined text-[18px]">delete</span>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function initDomainAndHostingFormHandlers() {
  const domainForm = document.getElementById('form-domain');
  if (domainForm) {
    domainForm.onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById('domain-form-id').value;
      const data = {
        domain: document.getElementById('domain-name').value.trim(),
        clientId: document.getElementById('domain-client-id').value,
        registrar: document.getElementById('domain-registrar').value.trim(),
        renewalDate: document.getElementById('domain-renewal-date').value,
        annualCost: Number(document.getElementById('domain-cost').value) || 0,
        status: document.getElementById('domain-status').value,
        dnsNotes: document.getElementById('domain-dns-notes').value.trim()
      };

      try {
        if (id) {
          await updateDocument('domains', id, data);
          showToast('Domínio atualizado!', 'success');
        } else {
          await createDocument('domains', data);
          showToast('Domínio cadastrado!', 'success');
        }
        closeModal('modal-domain');
      } catch (error) {
        showToast('Erro ao salvar domínio.', 'error');
      }
    };
  }

  const hostingForm = document.getElementById('form-hosting');
  if (hostingForm) {
    hostingForm.onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById('hosting-form-id').value;
      const data = {
        provider: document.getElementById('hosting-provider').value.trim(),
        clientId: document.getElementById('hosting-client-id').value,
        siteUrl: document.getElementById('hosting-site-url').value.trim(),
        repositoryUrl: document.getElementById('hosting-repo-url').value.trim(),
        plan: document.getElementById('hosting-plan').value.trim(),
        cost: Number(document.getElementById('hosting-cost').value) || 0,
        notes: document.getElementById('hosting-notes').value.trim()
      };

      try {
        if (id) {
          await updateDocument('hosting', id, data);
          showToast('Hospedagem atualizada!', 'success');
        } else {
          await createDocument('hosting', data);
          showToast('Hospedagem vinculada!', 'success');
        }
        closeModal('modal-hosting');
      } catch (error) {
        showToast('Erro ao salvar hospedagem.', 'error');
      }
    };
  }
}

window.openNewDomainModal = function() {
  document.getElementById('form-domain').reset();
  document.getElementById('domain-form-id').value = '';
  document.getElementById('modal-domain-title').textContent = 'Novo Domínio';
  document.getElementById('domain-status').value = 'Ativo';
  document.getElementById('domain-registrar').value = 'Registro.br';
  document.getElementById('domain-cost').value = '40';
  openModal('modal-domain');
};

window.openNewDomainForClient = function(clientId) {
  window.openNewDomainModal();
  document.getElementById('domain-client-id').value = clientId;
};

window.editDomainModal = function(id) {
  const d = allDomains.find(item => item.id === id);
  if (!d) return;

  document.getElementById('domain-form-id').value = d.id;
  document.getElementById('domain-name').value = d.domain || '';
  document.getElementById('domain-client-id').value = d.clientId || '';
  document.getElementById('domain-registrar').value = d.registrar || '';
  document.getElementById('domain-renewal-date').value = d.renewalDate || '';
  document.getElementById('domain-cost').value = d.annualCost || '';
  document.getElementById('domain-status').value = d.status || 'Ativo';
  document.getElementById('domain-dns-notes').value = d.dnsNotes || '';

  document.getElementById('modal-domain-title').textContent = 'Editar Domínio';
  openModal('modal-domain');
};

window.deleteDomainConfirm = async function(id, name) {
  if (confirm(`Deseja excluir o domínio "${name}"?`)) {
    try {
      await deleteDocument('domains', id);
      showToast('Domínio excluído!', 'info');
    } catch (e) {
      showToast('Erro ao excluir domínio.', 'error');
    }
  }
};

window.openNewHostingModal = function() {
  document.getElementById('form-hosting').reset();
  document.getElementById('hosting-form-id').value = '';
  document.getElementById('modal-hosting-title').textContent = 'Nova Hospedagem';
  document.getElementById('hosting-provider').value = 'Cloudflare Pages / Vercel';
  openModal('modal-hosting');
};

window.openNewHostingForClient = function(clientId) {
  window.openNewHostingModal();
  document.getElementById('hosting-client-id').value = clientId;
};

window.editHostingModal = function(id) {
  const h = allHostings.find(item => item.id === id);
  if (!h) return;

  document.getElementById('hosting-form-id').value = h.id;
  document.getElementById('hosting-provider').value = h.provider || '';
  document.getElementById('hosting-client-id').value = h.clientId || '';
  document.getElementById('hosting-site-url').value = h.siteUrl || '';
  document.getElementById('hosting-repo-url').value = h.repositoryUrl || '';
  document.getElementById('hosting-plan').value = h.plan || '';
  document.getElementById('hosting-cost').value = h.cost || '';
  document.getElementById('hosting-notes').value = h.notes || '';

  document.getElementById('modal-hosting-title').textContent = 'Editar Hospedagem';
  openModal('modal-hosting');
};

window.deleteHostingConfirm = async function(id, provider) {
  if (confirm(`Deseja excluir a hospedagem "${provider}"?`)) {
    try {
      await deleteDocument('hosting', id);
      showToast('Hospedagem excluída!', 'info');
    } catch (e) {
      showToast('Erro ao excluir hospedagem.', 'error');
    }
  }
};

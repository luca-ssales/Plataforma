import {
  subscribeToCollection,
  createDocument,
  updateDocument,
  deleteDocument,
  getCollection
} from './firestore.js';
import { uploadClientFile, deleteClientFile, getClientFiles } from './storage.js';
import {
  formatCurrency,
  formatDate,
  daysUntil,
  timeAgo,
  escapeHTML,
  showToast,
  openModal,
  closeModal
} from './utils.js';

let allClients = [];
let unsubscribe = null;
let activeClientId = null;
let currentClientTab = 'overview';
let clientSearchQuery = '';

export function initClients() {
  cleanupClients();

  const searchInput = document.getElementById('clients-search');
  if (searchInput) {
    searchInput.oninput = (e) => {
      clientSearchQuery = e.target.value.toLowerCase().trim();
      renderClientsList();
    };
  }

  unsubscribe = subscribeToCollection('clients', (data) => {
    allClients = data;
    renderClientsList();
    if (activeClientId) {
      const current = allClients.find(c => c.id === activeClientId);
      if (current) {
        renderClientDetail(current);
      }
    }
  });

  initClientFormHandlers();
}

export function cleanupClients() {
  if (typeof unsubscribe === 'function') {
    unsubscribe();
    unsubscribe = null;
  }
}

function renderClientsList() {
  const container = document.getElementById('clients-grid-container');
  if (!container) return;

  const filtered = allClients.filter(c => {
    return !clientSearchQuery ||
      (c.companyName && c.companyName.toLowerCase().includes(clientSearchQuery)) ||
      (c.responsibleName && c.responsibleName.toLowerCase().includes(clientSearchQuery)) ||
      (c.email && c.email.toLowerCase().includes(clientSearchQuery));
  });

  const countEl = document.getElementById('clients-count-text');
  if (countEl) {
    countEl.textContent = `Total: ${filtered.length} clientes`;
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-12 text-center text-outline bg-surface-container rounded-xl border border-outline-variant">
        <span class="material-symbols-outlined text-4xl mb-2 text-outline-variant">group_off</span>
        <p class="text-base font-medium">Nenhum cliente cadastrado.</p>
        <p class="text-sm text-outline mt-1">Crie um novo cliente ou converta um Lead do CRM.</p>
        <button onclick="window.openNewClientModal()" class="mt-4 px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-medium hover:brightness-110 transition-all">
          Cadastrar Cliente
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(client => `
    <div class="bg-surface-container border border-outline-variant rounded-xl p-5 hover:border-outline transition-all cursor-pointer group flex flex-col justify-between" onclick="window.openClientDetail('${client.id}')">
      <div>
        <div class="flex items-start justify-between mb-4">
          <div class="w-12 h-12 rounded-xl bg-surface-container-high border border-outline-variant overflow-hidden flex items-center justify-center text-primary font-bold text-lg shrink-0">
            ${client.logoUrl ? `<img src="${client.logoUrl}" class="w-full h-full object-cover" />` : (client.companyName || 'C').charAt(0).toUpperCase()}
          </div>
          <span class="px-2 py-0.5 rounded-full text-xs font-medium border ${client.status === 'Inativo' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' : 'bg-secondary/10 text-secondary border-secondary/20'}">
            ${escapeHTML(client.status || 'Ativo')}
          </span>
        </div>

        <h3 class="font-headline-sm text-base font-bold text-on-surface group-hover:text-primary transition-colors">${escapeHTML(client.companyName)}</h3>
        <p class="text-xs text-outline mt-0.5">${escapeHTML(client.responsibleName || 'Responsável não informado')}</p>

        <div class="mt-4 pt-3 border-t border-outline-variant/30 space-y-1.5 text-xs text-on-surface-variant">
          ${client.email ? `<div class="flex items-center gap-2 truncate"><span class="material-symbols-outlined text-[14px] text-outline">mail</span> ${escapeHTML(client.email)}</div>` : ''}
          ${client.whatsapp ? `<div class="flex items-center gap-2 text-secondary"><span class="material-symbols-outlined text-[14px]">chat</span> ${escapeHTML(client.whatsapp)}</div>` : ''}
          ${client.category ? `<div class="flex items-center gap-2 text-outline"><span class="material-symbols-outlined text-[14px]">category</span> ${escapeHTML(client.category)}</div>` : ''}
        </div>
      </div>

      <div class="mt-5 pt-3 border-t border-outline-variant/30 flex justify-between items-center text-xs">
        <span class="text-outline">Ver detalhes completos</span>
        <span class="material-symbols-outlined text-[18px] text-primary group-hover:translate-x-1 transition-transform">arrow_forward</span>
      </div>
    </div>
  `).join('');
}

export async function openClientDetail(clientId) {
  activeClientId = clientId;
  currentClientTab = 'overview';

  const listContainer = document.getElementById('clients-list-view');
  const detailContainer = document.getElementById('client-detail-view');

  if (listContainer) listContainer.classList.add('hidden');
  if (detailContainer) detailContainer.classList.remove('hidden');

  const client = allClients.find(c => c.id === clientId);
  if (client) {
    renderClientDetail(client);
  }
}

export function closeClientDetail() {
  activeClientId = null;
  const listContainer = document.getElementById('clients-list-view');
  const detailContainer = document.getElementById('client-detail-view');

  if (listContainer) listContainer.classList.remove('hidden');
  if (detailContainer) detailContainer.classList.add('hidden');
}

async function renderClientDetail(client) {
  // Update header info
  document.getElementById('cd-header-company').textContent = client.companyName;
  document.getElementById('cd-header-responsible').textContent = client.responsibleName 
    ? `${client.responsibleName}${client.document ? ` • Doc: ${client.document}` : ''}`
    : 'Responsável não informado';
  document.getElementById('cd-header-status').textContent = client.status || 'Ativo';
  document.getElementById('cd-header-category').textContent = client.category || 'Geral';
  
  const logoImg = document.getElementById('cd-header-logo');
  if (logoImg) {
    logoImg.src = client.logoUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(client.companyName)}&backgroundColor=1f1f27&textColor=8083ff`;
  }

  // Set active sub-tab style
  const subTabButtons = document.querySelectorAll('.client-subtab-btn');
  subTabButtons.forEach(btn => {
    const tabName = btn.getAttribute('data-tab');
    if (tabName === currentClientTab) {
      btn.className = 'client-subtab-btn pb-3 border-b-2 border-primary text-primary font-label-md text-label-md font-medium';
    } else {
      btn.className = 'client-subtab-btn pb-3 border-b-2 border-transparent text-outline hover:text-on-surface transition-colors font-label-md text-label-md';
    }
  });

  // Load sub-tab content
  const tabContent = document.getElementById('client-subtab-content');
  if (!tabContent) return;

  tabContent.innerHTML = `
    <div class="py-12 text-center text-outline">
      <span class="material-symbols-outlined text-2xl animate-spin">refresh</span>
      <p class="text-xs mt-2">Carregando informações...</p>
    </div>
  `;

  if (currentClientTab === 'overview') {
    await renderTabOverview(client, tabContent);
  } else if (currentClientTab === 'projects') {
    await renderTabProjects(client, tabContent);
  } else if (currentClientTab === 'contracts') {
    await renderTabContracts(client, tabContent);
  } else if (currentClientTab === 'finance') {
    await renderTabFinance(client, tabContent);
  } else if (currentClientTab === 'domain') {
    await renderTabDomain(client, tabContent);
  } else if (currentClientTab === 'hosting') {
    await renderTabHosting(client, tabContent);
  } else if (currentClientTab === 'files') {
    await renderTabFiles(client, tabContent);
  } else if (currentClientTab === 'maintenance') {
    await renderTabMaintenance(client, tabContent);
  } else if (currentClientTab === 'history') {
    await renderTabHistory(client, tabContent);
  }
}

// Sub-Tab 1: Overview
async function renderTabOverview(client, container) {
  const [projects, payments, maintenance] = await Promise.all([
    getCollection('projects', [{ field: 'clientId', op: '==', value: client.id }]),
    getCollection('payments', [{ field: 'clientId', op: '==', value: client.id }]),
    getCollection('maintenancePlans', [{ field: 'clientId', op: '==', value: client.id }])
  ]);

  const totalPaid = payments
    .filter(p => p.status === 'Pago')
    .reduce((sum, p) => sum + (Number(p.value) || 0), 0);

  const activeProjects = projects.filter(p => p.status !== 'Publicado' && p.status !== 'Aprovado');
  const mainPlan = maintenance[0] || null;

  container.innerHTML = `
    <div class="space-y-6">
      <!-- 3 Metrics Cards -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="bg-surface-container border border-outline-variant rounded-xl p-5 flex flex-col justify-between">
          <div class="flex justify-between items-start">
            <span class="font-label-md text-label-md text-outline">Receita Total Paga</span>
            <span class="material-symbols-outlined text-outline">payments</span>
          </div>
          <div class="mt-4">
            <div class="font-mono-md text-2xl font-bold text-on-surface">${formatCurrency(totalPaid)}</div>
            <div class="flex items-center gap-1 mt-1 text-secondary text-xs">
              <span class="material-symbols-outlined text-[14px]">check_circle</span>
              <span>${payments.filter(p => p.status === 'Pago').length} pagamentos confirmados</span>
            </div>
          </div>
        </div>

        <div class="bg-surface-container border border-outline-variant rounded-xl p-5 flex flex-col justify-between">
          <div class="flex justify-between items-start">
            <span class="font-label-md text-label-md text-outline">Projetos em Andamento</span>
            <span class="material-symbols-outlined text-outline">assignment</span>
          </div>
          <div class="mt-4">
            <div class="font-mono-md text-2xl font-bold text-on-surface">${activeProjects.length}</div>
            <div class="text-xs text-outline mt-1">${projects.length} projetos no total</div>
          </div>
        </div>

        <div class="bg-surface-container border border-outline-variant rounded-xl p-5 flex flex-col justify-between">
          <div class="flex justify-between items-start">
            <span class="font-label-md text-label-md text-outline">Manutenção Mensal</span>
            <span class="material-symbols-outlined text-outline">engineering</span>
          </div>
          <div class="mt-4">
            <div class="font-mono-md text-2xl font-bold text-on-surface">
              ${mainPlan ? formatCurrency(mainPlan.monthlyValue) + '/mês' : 'Sem Plano'}
            </div>
            <div class="text-xs text-outline mt-1">
              ${mainPlan ? `Dia de cobrança: ${mainPlan.billingDay || 10}` : 'Clique na aba Manutenção para ativar'}
            </div>
          </div>
        </div>
      </div>

      <!-- 2-Column Split: Ongoing Projects & Recent Finance -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div class="lg:col-span-2 space-y-4">
          <div class="flex justify-between items-center">
            <h3 class="font-headline-sm text-base font-semibold text-on-surface">Projetos em Andamento</h3>
            <button onclick="window.setClientSubTab('projects')" class="text-xs text-primary hover:underline">Ver todos</button>
          </div>

          <div class="bg-surface-container border border-outline-variant rounded-xl overflow-hidden shadow-sm">
            ${projects.length === 0 ? `
              <div class="p-8 text-center text-outline text-sm">
                Nenhum projeto cadastrado para este cliente.
                <button onclick="window.openNewProjectForClient('${client.id}')" class="block mx-auto mt-2 text-primary hover:underline text-xs">Criar Projeto</button>
              </div>
            ` : `
              <table class="w-full text-left border-collapse">
                <thead class="bg-surface-container-high border-b border-outline-variant text-xs text-outline">
                  <tr>
                    <th class="p-3 font-medium">Projeto</th>
                    <th class="p-3 font-medium">Status</th>
                    <th class="p-3 font-medium">Progresso</th>
                    <th class="p-3 font-medium text-right">Valor</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-outline-variant/30 text-sm">
                  ${projects.slice(0, 4).map(p => `
                    <tr class="hover:bg-surface-container-high/40 transition-colors">
                      <td class="p-3">
                        <div class="font-medium text-on-surface">${escapeHTML(p.title)}</div>
                        <div class="text-xs text-outline">${escapeHTML(p.type || 'Website')}</div>
                      </td>
                      <td class="p-3">
                        <span class="px-2 py-0.5 rounded-full text-xs font-medium border bg-primary/10 text-primary border-primary/20">
                          ${escapeHTML(p.status || 'Briefing')}
                        </span>
                      </td>
                      <td class="p-3">
                        <div class="flex items-center gap-2">
                          <div class="w-20 bg-surface-container-high h-1.5 rounded-full overflow-hidden">
                            <div class="bg-primary h-full" style="width: ${p.progress || 0}%"></div>
                          </div>
                          <span class="font-mono-md text-xs text-outline">${p.progress || 0}%</span>
                        </div>
                      </td>
                      <td class="p-3 text-right font-mono-md text-xs font-medium">
                        ${formatCurrency(p.value)}
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            `}
          </div>

          <!-- Client Notes & Address -->
          <div class="bg-surface-container border border-outline-variant rounded-xl p-5 space-y-3">
            <h4 class="text-xs font-semibold uppercase tracking-wider text-outline">Dados de Contato & Informações</h4>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-on-surface">
              <div><strong class="text-outline">CNPJ/CPF:</strong> ${escapeHTML(client.document || 'Não informado')}</div>
              <div><strong class="text-outline">WhatsApp:</strong> ${escapeHTML(client.whatsapp || 'Não informado')}</div>
              <div><strong class="text-outline">E-mail:</strong> ${escapeHTML(client.email || 'Não informado')}</div>
              <div><strong class="text-outline">Endereço:</strong> ${escapeHTML(client.address || 'Não informado')}</div>
            </div>
            ${client.notes ? `
              <div class="pt-2 border-t border-outline-variant/30 text-xs text-outline">
                <strong class="text-on-surface">Observações:</strong> ${escapeHTML(client.notes)}
              </div>
            ` : ''}
          </div>
        </div>

        <!-- Right Side: Recent Financials -->
        <div class="space-y-4">
          <div class="flex justify-between items-center">
            <h3 class="font-headline-sm text-base font-semibold text-on-surface">Financeiro Recente</h3>
            <button onclick="window.setClientSubTab('finance')" class="text-xs text-primary hover:underline">Ver faturas</button>
          </div>

          <div class="bg-surface-container border border-outline-variant rounded-xl p-4 flex flex-col gap-3">
            ${payments.length === 0 ? `
              <div class="py-6 text-center text-outline text-xs">Nenhum pagamento registrado.</div>
            ` : payments.slice(0, 5).map(pay => `
              <div class="flex items-center justify-between pb-3 border-b border-outline-variant/30 last:border-0">
                <div class="flex items-center gap-3">
                  <div class="w-8 h-8 rounded-lg bg-surface-container-high flex items-center justify-center text-outline">
                    <span class="material-symbols-outlined text-[16px]">receipt_long</span>
                  </div>
                  <div>
                    <div class="text-xs font-medium text-on-surface">${escapeHTML(pay.description)}</div>
                    <div class="text-[11px] text-outline">Venc: ${formatDate(pay.dueDate)}</div>
                  </div>
                </div>
                <div class="text-right">
                  <div class="font-mono-md text-xs font-semibold">${formatCurrency(pay.value)}</div>
                  <div class="text-[10px] font-semibold uppercase tracking-wider ${pay.status === 'Pago' ? 'text-secondary' : 'text-amber-400'}">
                    ${pay.status}
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

// Sub-Tab 2: Projects
async function renderTabProjects(client, container) {
  const projects = await getCollection('projects', [{ field: 'clientId', op: '==', value: client.id }]);

  container.innerHTML = `
    <div class="space-y-4">
      <div class="flex justify-between items-center">
        <div>
          <h3 class="font-headline-sm text-base font-semibold text-on-surface">Projetos do Cliente</h3>
          <p class="text-xs text-outline">Gerencie o desenvolvimento, escopo e prazos.</p>
        </div>
        <button onclick="window.openNewProjectForClient('${client.id}')" class="px-3 py-1.5 bg-primary text-on-primary rounded-lg text-xs font-medium hover:brightness-110 transition-all flex items-center gap-1.5">
          <span class="material-symbols-outlined text-[16px]">add</span> Novo Projeto
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${projects.length === 0 ? `
          <div class="col-span-full py-10 text-center text-outline bg-surface-container rounded-xl border border-outline-variant">
            Nenhum projeto cadastrado ainda.
          </div>
        ` : projects.map(p => `
          <div class="bg-surface-container border border-outline-variant rounded-xl p-4 flex flex-col justify-between hover:border-outline transition-all">
            <div>
              <div class="flex justify-between items-start mb-2">
                <span class="px-2 py-0.5 rounded text-[11px] font-medium border bg-primary/10 text-primary border-primary/20">${escapeHTML(p.status || 'Briefing')}</span>
                <span class="font-mono-md text-xs font-semibold text-on-surface">${formatCurrency(p.value)}</span>
              </div>
              <h4 class="font-bold text-on-surface text-base">${escapeHTML(p.title)}</h4>
              <p class="text-xs text-outline mt-1 line-clamp-2">${escapeHTML(p.description || 'Sem descrição')}</p>
              
              <div class="mt-4 space-y-1">
                <div class="flex justify-between text-xs text-outline">
                  <span>Progresso</span>
                  <span class="font-mono-md">${p.progress || 0}%</span>
                </div>
                <div class="w-full bg-surface-container-high h-2 rounded-full overflow-hidden">
                  <div class="bg-primary h-full" style="width: ${p.progress || 0}%"></div>
                </div>
              </div>
            </div>

            <div class="mt-4 pt-3 border-t border-outline-variant/30 flex justify-between items-center text-xs">
              <span class="text-outline">Prazo: ${formatDate(p.deadline) || 'A combinar'}</span>
              <div class="flex gap-2">
                ${p.previewUrl ? `<a href="${p.previewUrl}" target="_blank" class="text-primary hover:underline flex items-center gap-1"><span class="material-symbols-outlined text-[14px]">open_in_new</span> Preview</a>` : ''}
                <button onclick="window.editProjectModal('${p.id}')" class="text-outline hover:text-on-surface">Editar</button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

// Sub-Tab 3: Contracts
async function renderTabContracts(client, container) {
  const contracts = await getCollection('contracts', [{ field: 'clientId', op: '==', value: client.id }]);

  container.innerHTML = `
    <div class="space-y-4">
      <div class="flex justify-between items-center">
        <div>
          <h3 class="font-headline-sm text-base font-semibold text-on-surface">Contratos Jurídicos</h3>
          <p class="text-xs text-outline">Contratos gerados com preenchimento automático das variáveis.</p>
        </div>
        <button onclick="window.openNewContractForClient('${client.id}')" class="px-3 py-1.5 bg-primary text-on-primary rounded-lg text-xs font-medium hover:brightness-110 transition-all flex items-center gap-1.5">
          <span class="material-symbols-outlined text-[16px]">add</span> Gerar Contrato
        </button>
      </div>

      <div class="space-y-3">
        ${contracts.length === 0 ? `
          <div class="py-10 text-center text-outline bg-surface-container rounded-xl border border-outline-variant">
            Nenhum contrato gerado para este cliente ainda.
          </div>
        ` : contracts.map(c => `
          <div class="bg-surface-container border border-outline-variant rounded-xl p-4 flex items-center justify-between hover:border-outline transition-all">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-lg bg-surface-container-high flex items-center justify-center text-primary">
                <span class="material-symbols-outlined">description</span>
              </div>
              <div>
                <h4 class="font-medium text-sm text-on-surface">${escapeHTML(c.title)}</h4>
                <div class="text-xs text-outline mt-0.5 flex items-center gap-3">
                  <span>Valor: ${formatCurrency(c.value)}</span>
                  <span>Status: <strong class="text-primary">${escapeHTML(c.status || 'Rascunho')}</strong></span>
                  <span>Data: ${formatDate(c.createdAt)}</span>
                </div>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button onclick="window.printContract('${c.id}')" class="px-3 py-1.5 bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant rounded-lg text-xs text-on-surface font-medium transition-colors flex items-center gap-1">
                <span class="material-symbols-outlined text-[14px]">print</span> Imprimir / PDF
              </button>
              <button onclick="window.editContractModal('${c.id}')" class="p-1.5 text-outline hover:text-on-surface rounded hover:bg-surface-container-high">
                <span class="material-symbols-outlined text-[18px]">edit</span>
              </button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

// Sub-Tab 4: Finance
async function renderTabFinance(client, container) {
  const payments = await getCollection('payments', [{ field: 'clientId', op: '==', value: client.id }]);

  container.innerHTML = `
    <div class="space-y-4">
      <div class="flex justify-between items-center">
        <div>
          <h3 class="font-headline-sm text-base font-semibold text-on-surface">Faturas & Pagamentos</h3>
          <p class="text-xs text-outline">Entradas, entregas, serviços e manutenções.</p>
        </div>
        <button onclick="window.openNewPaymentForClient('${client.id}')" class="px-3 py-1.5 bg-primary text-on-primary rounded-lg text-xs font-medium hover:brightness-110 transition-all flex items-center gap-1.5">
          <span class="material-symbols-outlined text-[16px]">add</span> Nova Fatura
        </button>
      </div>

      <div class="bg-surface-container border border-outline-variant rounded-xl overflow-hidden">
        ${payments.length === 0 ? `
          <div class="p-8 text-center text-outline text-sm">Nenhum pagamento registrado para este cliente.</div>
        ` : `
          <table class="w-full text-left border-collapse">
            <thead class="bg-surface-container-high border-b border-outline-variant text-xs text-outline">
              <tr>
                <th class="p-3 font-medium">Descrição</th>
                <th class="p-3 font-medium">Tipo</th>
                <th class="p-3 font-medium">Vencimento</th>
                <th class="p-3 font-medium text-right">Valor</th>
                <th class="p-3 font-medium">Status</th>
                <th class="p-3 font-medium text-right">Ação</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline-variant/30 text-sm">
              ${payments.map(pay => `
                <tr class="hover:bg-surface-container-high/40 transition-colors">
                  <td class="p-3 font-medium text-on-surface">${escapeHTML(pay.description)}</td>
                  <td class="p-3 text-xs text-outline">${escapeHTML(pay.type || 'Serviço')}</td>
                  <td class="p-3 text-xs">${formatDate(pay.dueDate)}</td>
                  <td class="p-3 text-right font-mono-md text-xs font-bold">${formatCurrency(pay.value)}</td>
                  <td class="p-3">
                    <span class="px-2 py-0.5 rounded-full text-xs font-semibold ${pay.status === 'Pago' ? 'bg-secondary/10 text-secondary border border-secondary/20' : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'}">
                      ${pay.status}
                    </span>
                  </td>
                  <td class="p-3 text-right">
                    ${pay.status !== 'Pago' ? `
                      <button onclick="window.markPaymentPaid('${pay.id}')" class="px-2 py-1 bg-secondary/10 hover:bg-secondary/20 text-secondary rounded text-xs border border-secondary/20 font-medium transition-colors">
                        Marcar Pago
                      </button>
                    ` : `<span class="text-xs text-outline">Pago em ${formatDate(pay.paidAt)}</span>`}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `}
      </div>
    </div>
  `;
}

// Sub-Tab 5: Domain
async function renderTabDomain(client, container) {
  const domains = await getCollection('domains', [{ field: 'clientId', op: '==', value: client.id }]);

  container.innerHTML = `
    <div class="space-y-4">
      <div class="flex justify-between items-center">
        <div>
          <h3 class="font-headline-sm text-base font-semibold text-on-surface">Domínios do Cliente</h3>
          <p class="text-xs text-outline">Acompanhe vencimentos, registros e alertas de renovação.</p>
        </div>
        <button onclick="window.openNewDomainForClient('${client.id}')" class="px-3 py-1.5 bg-primary text-on-primary rounded-lg text-xs font-medium hover:brightness-110 transition-all flex items-center gap-1.5">
          <span class="material-symbols-outlined text-[16px]">add</span> Adicionar Domínio
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${domains.length === 0 ? `
          <div class="col-span-full py-10 text-center text-outline bg-surface-container rounded-xl border border-outline-variant">
            Nenhum domínio vinculado a este cliente.
          </div>
        ` : domains.map(d => {
          const daysLeft = daysUntil(d.renewalDate);
          let alertClass = 'bg-secondary/10 text-secondary border-secondary/20';
          let alertText = `${daysLeft} dias restantes`;
          if (daysLeft <= 1) {
            alertClass = 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse';
            alertText = 'VENCE HOJE/AMANHÃ!';
          } else if (daysLeft <= 7) {
            alertClass = 'bg-rose-500/10 text-rose-400 border-rose-500/20';
            alertText = `Alerta: ${daysLeft} dias para vencer`;
          } else if (daysLeft <= 30) {
            alertClass = 'bg-amber-500/10 text-amber-400 border-amber-500/20';
            alertText = `Atenção: ${daysLeft} dias para vencer`;
          }

          return `
            <div class="bg-surface-container border border-outline-variant rounded-xl p-5 space-y-3">
              <div class="flex justify-between items-start">
                <div>
                  <span class="font-mono-md text-base font-bold text-primary flex items-center gap-1">
                    <span class="material-symbols-outlined text-[18px]">language</span>
                    ${escapeHTML(d.domain)}
                  </span>
                  <div class="text-xs text-outline mt-0.5">Registrador: ${escapeHTML(d.registrar || 'Registro.br / Cloudflare')}</div>
                </div>
                <span class="px-2 py-0.5 rounded text-xs font-semibold border ${alertClass}">
                  ${alertText}
                </span>
              </div>

              <div class="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-outline-variant/30">
                <div><span class="text-outline">Renovação:</span> ${formatDate(d.renewalDate)}</div>
                <div><span class="text-outline">Custo Anual:</span> ${formatCurrency(d.annualCost)}</div>
              </div>

              ${d.dnsNotes ? `
                <div class="bg-surface-container-low p-2.5 rounded-lg border border-outline-variant/30 text-xs font-mono-md text-outline">
                  ${escapeHTML(d.dnsNotes)}
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

// Sub-Tab 6: Hosting
async function renderTabHosting(client, container) {
  const hostings = await getCollection('hosting', [{ field: 'clientId', op: '==', value: client.id }]);

  container.innerHTML = `
    <div class="space-y-4">
      <div class="flex justify-between items-center">
        <div>
          <h3 class="font-headline-sm text-base font-semibold text-on-surface">Serviço de Hospedagem</h3>
          <p class="text-xs text-outline">Provedores, servidores, repositórios e infraestrutura.</p>
        </div>
        <button onclick="window.openNewHostingForClient('${client.id}')" class="px-3 py-1.5 bg-primary text-on-primary rounded-lg text-xs font-medium hover:brightness-110 transition-all flex items-center gap-1.5">
          <span class="material-symbols-outlined text-[16px]">add</span> Vincular Hospedagem
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${hostings.length === 0 ? `
          <div class="col-span-full py-10 text-center text-outline bg-surface-container rounded-xl border border-outline-variant">
            Nenhuma hospedagem configurada.
          </div>
        ` : hostings.map(h => `
          <div class="bg-surface-container border border-outline-variant rounded-xl p-5 space-y-3">
            <div class="flex justify-between items-center">
              <span class="px-2 py-0.5 bg-primary/10 text-primary border border-primary/20 rounded text-xs font-bold">
                ${escapeHTML(h.provider)}
              </span>
              <span class="text-xs text-outline">${h.plan || 'Plano Padrão'}</span>
            </div>

            <div class="space-y-1 text-xs">
              ${h.siteUrl ? `<div><strong class="text-outline">URL Produção:</strong> <a href="${h.siteUrl}" target="_blank" class="text-primary hover:underline">${escapeHTML(h.siteUrl)}</a></div>` : ''}
              ${h.repositoryUrl ? `<div><strong class="text-outline">Repositório:</strong> <a href="${h.repositoryUrl}" target="_blank" class="text-outline hover:text-on-surface hover:underline">${escapeHTML(h.repositoryUrl)}</a></div>` : ''}
              <div><strong class="text-outline">Custo:</strong> ${formatCurrency(h.cost)}</div>
            </div>

            ${h.notes ? `
              <p class="text-xs text-outline bg-surface-container-low p-2 rounded border border-outline-variant/30">${escapeHTML(h.notes)}</p>
            ` : ''}
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

// Sub-Tab 7: Files (Firebase Storage)
async function renderTabFiles(client, container) {
  const files = await getClientFiles(client.id);

  container.innerHTML = `
    <div class="space-y-5">
      <div class="flex justify-between items-center">
        <div>
          <h3 class="font-headline-sm text-base font-semibold text-on-surface">Arquivos & Armazenamento em Nuvem</h3>
          <p class="text-xs text-outline">Logos, fotos, contratos escaneados, briefings e documentos.</p>
        </div>
      </div>

      <!-- Drag & Drop Upload Box -->
      <div class="border-2 border-dashed border-outline-variant/60 hover:border-primary bg-surface-container-low rounded-xl p-6 text-center transition-colors cursor-pointer" onclick="document.getElementById('client-file-input').click()">
        <input type="file" id="client-file-input" class="hidden" onchange="window.handleClientFileUpload(event, '${client.id}')" />
        <span class="material-symbols-outlined text-4xl text-primary mb-2">cloud_upload</span>
        <p class="text-sm font-medium text-on-surface">Clique ou arraste arquivos para fazer upload</p>
        <p class="text-xs text-outline mt-1">Armazenado diretamente no Firebase Storage do cliente</p>
      </div>

      <!-- Files List -->
      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        ${files.length === 0 ? `
          <div class="col-span-full py-8 text-center text-outline text-xs">
            Nenhum arquivo enviado para este cliente ainda.
          </div>
        ` : files.map(f => `
          <div class="bg-surface-container border border-outline-variant rounded-lg p-3 flex items-center justify-between group hover:border-outline transition-all">
            <div class="flex items-center gap-3 min-w-0">
              <span class="material-symbols-outlined text-primary text-2xl shrink-0">draft</span>
              <div class="min-w-0">
                <h5 class="text-xs font-semibold text-on-surface truncate">${escapeHTML(f.name)}</h5>
                <p class="text-[11px] text-outline">${(f.size / 1024).toFixed(1)} KB • ${formatDate(f.createdAt)}</p>
              </div>
            </div>
            <div class="flex items-center gap-1 shrink-0 ml-2">
              <a href="${f.url}" target="_blank" download="${f.name}" class="p-1 text-outline hover:text-primary rounded hover:bg-surface-container-high" title="Baixar / Visualizar">
                <span class="material-symbols-outlined text-[18px]">download</span>
              </a>
              <button onclick="window.deleteFileConfirm('${f.id}', '${f.path || ''}')" class="p-1 text-outline hover:text-rose-400 rounded hover:bg-surface-container-high" title="Excluir">
                <span class="material-symbols-outlined text-[18px]">delete</span>
              </button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

// Sub-Tab 8: Maintenance Plans
async function renderTabMaintenance(client, container) {
  const plans = await getCollection('maintenancePlans', [{ field: 'clientId', op: '==', value: client.id }]);
  const plan = plans[0] || null;

  container.innerHTML = `
    <div class="space-y-5">
      <div class="flex justify-between items-center">
        <div>
          <h3 class="font-headline-sm text-base font-semibold text-on-surface">Plano de Manutenção Contínua</h3>
          <p class="text-xs text-outline">Controle de horas/minutos, SLA e histórico de chamados de suporte.</p>
        </div>
        <button onclick="window.openMaintenancePlanModal('${client.id}', '${plan ? plan.id : ''}')" class="px-3 py-1.5 bg-primary text-on-primary rounded-lg text-xs font-medium hover:brightness-110 transition-all">
          ${plan ? 'Editar Plano' : 'Configurar Plano'}
        </button>
      </div>

      ${!plan ? `
        <div class="py-10 text-center text-outline bg-surface-container rounded-xl border border-outline-variant">
          <span class="material-symbols-outlined text-3xl mb-2 text-outline-variant">support_agent</span>
          <p class="text-sm font-medium">Nenhum plano de manutenção ativo para este cliente.</p>
          <button onclick="window.openMaintenancePlanModal('${client.id}', '')" class="mt-3 text-xs text-primary hover:underline">Ativar plano de manutenção mensal</button>
        </div>
      ` : `
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div class="bg-surface-container border border-outline-variant rounded-xl p-4">
            <span class="text-xs text-outline">Valor Mensal (MRR)</span>
            <div class="font-mono-md text-xl font-bold text-secondary mt-1">${formatCurrency(plan.monthlyValue)}</div>
            <div class="text-[11px] text-outline mt-1">Cobrança todo dia ${plan.billingDay || 10}</div>
          </div>

          <div class="bg-surface-container border border-outline-variant rounded-xl p-4">
            <span class="text-xs text-outline">Tempo Utilizado este Mês</span>
            <div class="font-mono-md text-xl font-bold text-on-surface mt-1">${plan.usedMinutes || 0} min / ${plan.includedMinutes || 120} min</div>
            <div class="w-full bg-surface-container-high h-1.5 rounded-full mt-2 overflow-hidden">
              <div class="bg-primary h-full" style="width: ${Math.min(100, ((plan.usedMinutes || 0) / (plan.includedMinutes || 120)) * 100)}%"></div>
            </div>
          </div>

          <div class="bg-surface-container border border-outline-variant rounded-xl p-4">
            <span class="text-xs text-outline">Status do Contrato</span>
            <div class="text-base font-bold text-on-surface mt-1">${plan.status || 'Ativo'}</div>
            <div class="text-[11px] text-outline mt-1">Início: ${formatDate(plan.startDate) || 'Recente'}</div>
          </div>
        </div>

        <!-- Requests Log -->
        <div class="bg-surface-container border border-outline-variant rounded-xl p-5 space-y-3">
          <div class="flex justify-between items-center">
            <h4 class="font-semibold text-sm text-on-surface">Histórico de Solicitações / Chamados</h4>
            <button onclick="window.addMaintenanceRequestPrompt('${plan.id}')" class="px-2.5 py-1 bg-surface-container-high text-xs rounded border border-outline-variant hover:border-outline text-on-surface">
              + Registrar Chamado
            </button>
          </div>

          <div class="space-y-2">
            ${(!plan.requestHistory || plan.requestHistory.length === 0) ? `
              <p class="text-xs text-outline py-4 text-center">Nenhum chamado registrado recentemente.</p>
            ` : plan.requestHistory.map(req => `
              <div class="p-3 bg-surface-container-low rounded-lg border border-outline-variant/30 flex justify-between items-center text-xs">
                <div>
                  <div class="font-medium text-on-surface">${escapeHTML(req.description)}</div>
                  <div class="text-outline text-[11px]">${formatDate(req.date)} • Gasto: ${req.minutes} minutos</div>
                </div>
                <span class="text-secondary font-semibold">${req.status || 'Resolvido'}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `}
    </div>
  `;
}

// Sub-Tab 9: History
async function renderTabHistory(client, container) {
  const logs = await getCollection('activityLogs', [{ field: 'entityId', op: '==', value: client.id }]);

  container.innerHTML = `
    <div class="space-y-4">
      <h3 class="font-headline-sm text-base font-semibold text-on-surface">Linha do Tempo do Cliente</h3>
      <div class="bg-surface-container border border-outline-variant rounded-xl p-5">
        ${logs.length === 0 ? `
          <div class="py-8 text-center text-outline text-xs">Nenhum registro de auditoria específico encontrado.</div>
        ` : logs.map(l => `
          <div class="pl-6 py-3 border-l-2 border-primary/40 relative space-y-1 mb-2">
            <div class="absolute -left-[5px] top-4 w-2 h-2 rounded-full bg-primary"></div>
            <div class="text-xs font-semibold text-on-surface">${escapeHTML(l.title)}</div>
            <div class="text-xs text-outline">${escapeHTML(l.description || '')}</div>
            <div class="text-[10px] text-outline-variant">${formatDate(l.createdAt, true)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

// Global Tab switcher for client detail
window.setClientSubTab = function(tabName) {
  currentClientTab = tabName;
  const client = allClients.find(c => c.id === activeClientId);
  if (client) {
    renderClientDetail(client);
  }
};

window.openClientDetail = openClientDetail;
window.closeClientDetail = closeClientDetail;

window.openNewClientModal = function() {
  document.getElementById('form-client').reset();
  document.getElementById('client-form-id').value = '';
  document.getElementById('modal-client-title').textContent = 'Novo Cliente';
  document.getElementById('client-status').value = 'Ativo';
  openModal('modal-client');
};

window.editCurrentClientModal = function() {
  const client = allClients.find(c => c.id === activeClientId);
  if (!client) return;

  document.getElementById('client-form-id').value = client.id;
  document.getElementById('client-company').value = client.companyName || '';
  document.getElementById('client-responsible').value = client.responsibleName || '';
  document.getElementById('client-doc').value = client.document || '';
  document.getElementById('client-whatsapp').value = client.whatsapp || '';
  document.getElementById('client-email').value = client.email || '';
  document.getElementById('client-address').value = client.address || '';
  document.getElementById('client-category').value = client.category || '';
  document.getElementById('client-status').value = client.status || 'Ativo';
  document.getElementById('client-notes').value = client.notes || '';

  document.getElementById('modal-client-title').textContent = 'Editar Cliente';
  openModal('modal-client');
};

function initClientFormHandlers() {
  const form = document.getElementById('form-client');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById('client-form-id').value;
      const data = {
        companyName: document.getElementById('client-company').value.trim(),
        responsibleName: document.getElementById('client-responsible').value.trim(),
        document: document.getElementById('client-doc').value.trim(),
        whatsapp: document.getElementById('client-whatsapp').value.trim(),
        phone: document.getElementById('client-whatsapp').value.trim(),
        email: document.getElementById('client-email').value.trim(),
        address: document.getElementById('client-address').value.trim(),
        category: document.getElementById('client-category').value.trim(),
        status: document.getElementById('client-status').value,
        notes: document.getElementById('client-notes').value.trim()
      };

      try {
        if (id) {
          await updateDocument('clients', id, data);
          showToast('Cliente atualizado!', 'success');
        } else {
          await createDocument('clients', data);
          showToast('Cliente cadastrado!', 'success');
        }
        closeModal('modal-client');
      } catch (error) {
        showToast('Erro ao salvar cliente.', 'error');
      }
    };
  }
}

// File Upload Handler
window.handleClientFileUpload = async function(event, clientId) {
  const file = event.target.files[0];
  if (!file) return;

  try {
    showToast('Enviando arquivo...', 'info');
    await uploadClientFile(clientId, file, 'documents');
    window.setClientSubTab('files');
  } catch (e) {
    showToast('Falha no upload.', 'error');
  }
};

window.deleteFileConfirm = async function(fileId, path) {
  if (confirm('Deseja excluir este arquivo?')) {
    await deleteClientFile(fileId, path);
    window.setClientSubTab('files');
  }
};

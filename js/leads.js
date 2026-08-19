import { subscribeToCollection, createDocument, updateDocument, deleteDocument } from './firestore.js';
import { formatCurrency, escapeHTML, showToast, openModal, closeModal } from './utils.js';

export const LEAD_STATUSES = [
  'Novo',
  'Pesquisar',
  'Demo Pendente',
  'Demo Criada',
  'Contato Enviado',
  'Aguardando Resposta',
  'Interessado',
  'Proposta Enviada',
  'Negociação',
  'Fechado',
  'Perdido'
];

let allLeads = [];
let unsubscribe = null;
let currentView = 'table'; // 'table' | 'kanban'
let searchQuery = '';
let statusFilter = 'ALL';
let nicheFilter = 'ALL';
let currentSort = 'createdAt_desc';

export function initLeads() {
  cleanupLeads();

  const btnTable = document.getElementById('btn-leads-table');
  const btnKanban = document.getElementById('btn-leads-kanban');
  const searchInput = document.getElementById('leads-search');
  const statusSelect = document.getElementById('leads-status-filter');
  const nicheSelect = document.getElementById('leads-niche-filter');
  const sortSelect = document.getElementById('leads-sort-select');

  if (btnTable) {
    btnTable.onclick = () => setView('table');
  }
  if (btnKanban) {
    btnKanban.onclick = () => setView('kanban');
  }
  if (searchInput) {
    searchInput.oninput = (e) => {
      searchQuery = e.target.value.toLowerCase().trim();
      renderLeads();
    };
  }
  if (statusSelect) {
    statusSelect.onchange = (e) => {
      statusFilter = e.target.value;
      renderLeads();
    };
  }
  if (nicheSelect) {
    nicheSelect.onchange = (e) => {
      nicheFilter = e.target.value;
      renderLeads();
    };
  }
  if (sortSelect) {
    sortSelect.onchange = (e) => {
      currentSort = e.target.value;
      renderLeads();
    };
  }

  // Subscribe to real-time leads
  unsubscribe = subscribeToCollection('leads', (data) => {
    allLeads = data;
    populateNicheFilter(allLeads);
    renderLeads();
  });

  initLeadFormHandlers();
}

export function cleanupLeads() {
  if (typeof unsubscribe === 'function') {
    unsubscribe();
    unsubscribe = null;
  }
}

function setView(view) {
  currentView = view;
  const viewTable = document.getElementById('leads-view-table');
  const viewKanban = document.getElementById('leads-view-kanban');
  const btnTable = document.getElementById('btn-leads-table');
  const btnKanban = document.getElementById('btn-leads-kanban');

  if (view === 'table') {
    viewTable?.classList.remove('hidden');
    viewKanban?.classList.add('hidden');
    btnTable?.classList.add('bg-surface-container-highest', 'text-on-surface', 'border-outline-variant');
    btnTable?.classList.remove('text-outline', 'border-transparent');
    btnKanban?.classList.remove('bg-surface-container-highest', 'text-on-surface', 'border-outline-variant');
    btnKanban?.classList.add('text-outline', 'border-transparent');
  } else {
    viewKanban?.classList.remove('hidden');
    viewTable?.classList.add('hidden');
    btnKanban?.classList.add('bg-surface-container-highest', 'text-on-surface', 'border-outline-variant');
    btnKanban?.classList.remove('text-outline', 'border-transparent');
    btnTable?.classList.remove('bg-surface-container-highest', 'text-on-surface', 'border-outline-variant');
    btnTable?.classList.add('text-outline', 'border-transparent');
  }
  renderLeads();
}

function populateNicheFilter(leads) {
  const nicheSelect = document.getElementById('leads-niche-filter');
  if (!nicheSelect) return;

  const niches = Array.from(new Set(leads.map(l => l.niche).filter(Boolean))).sort();
  const currentVal = nicheSelect.value;
  
  nicheSelect.innerHTML = '<option value="ALL">Todos os Nichos</option>' + 
    niches.map(n => `<option value="${escapeHTML(n)}">${escapeHTML(n)}</option>`).join('');
  
  if (niches.includes(currentVal)) {
    nicheSelect.value = currentVal;
  }
}

function getFilteredLeads() {
  let list = allLeads.filter(lead => {
    const matchSearch = !searchQuery || 
      (lead.companyName && lead.companyName.toLowerCase().includes(searchQuery)) ||
      (lead.email && lead.email.toLowerCase().includes(searchQuery)) ||
      (lead.niche && lead.niche.toLowerCase().includes(searchQuery)) ||
      (lead.city && lead.city.toLowerCase().includes(searchQuery));

    const matchStatus = statusFilter === 'ALL' || lead.status === statusFilter;
    const matchNiche = nicheFilter === 'ALL' || lead.niche === nicheFilter;

    return matchSearch && matchStatus && matchNiche;
  });

  // Sorting
  list.sort((a, b) => {
    if (currentSort === 'createdAt_desc') return new Date(b.createdAt) - new Date(a.createdAt);
    if (currentSort === 'createdAt_asc') return new Date(a.createdAt) - new Date(b.createdAt);
    if (currentSort === 'value_desc') return (Number(b.estimatedValue) || 0) - (Number(a.estimatedValue) || 0);
    if (currentSort === 'value_asc') return (Number(a.estimatedValue) || 0) - (Number(b.estimatedValue) || 0);
    if (currentSort === 'name_asc') return (a.companyName || '').localeCompare(b.companyName || '');
    return 0;
  });

  return list;
}

function renderLeads() {
  const filtered = getFilteredLeads();

  // Update counter
  const counter = document.getElementById('leads-counter-text');
  if (counter) {
    counter.textContent = `Mostrando ${filtered.length} de ${allLeads.length} leads`;
  }

  if (currentView === 'table') {
    renderTableView(filtered);
  } else {
    renderKanbanView(filtered);
  }
}

function getStatusBadge(status) {
  const map = {
    'Novo': 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    'Pesquisar': 'bg-purple-500/10 text-purple-400 border-purple-500/20',
    'Demo Pendente': 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    'Demo Criada': 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
    'Contato Enviado': 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
    'Aguardando Resposta': 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
    'Interessado': 'bg-teal-500/10 text-teal-400 border-teal-500/20',
    'Proposta Enviada': 'bg-violet-500/10 text-violet-400 border-violet-500/20',
    'Negociação': 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    'Fechado': 'bg-green-500/20 text-green-300 border-green-500/40 font-semibold',
    'Perdido': 'bg-rose-500/10 text-rose-400 border-rose-500/20'
  };

  const badgeClass = map[status] || 'bg-surface-container-highest text-outline border-outline-variant';
  return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${badgeClass}">${escapeHTML(status || 'Novo')}</span>`;
}

function renderTableView(leads) {
  const tbody = document.getElementById('leads-table-body');
  if (!tbody) return;

  if (leads.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="p-8 text-center text-outline">
          <span class="material-symbols-outlined text-3xl mb-2 text-outline-variant">contact_page</span>
          <p class="text-sm">Nenhum lead encontrado com os filtros atuais.</p>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = leads.map(lead => `
    <tr class="hover:bg-surface-container-highest/40 transition-colors group border-b border-outline-variant/30">
      <td class="p-3 text-center w-10">
        <input type="checkbox" class="rounded bg-surface-container-lowest border-outline-variant text-primary focus:ring-primary/50 cursor-pointer" />
      </td>
      <td class="p-3">
        <div class="font-medium text-on-surface hover:text-primary cursor-pointer" onclick="window.editLeadModal('${lead.id}')">${escapeHTML(lead.companyName)}</div>
        <div class="text-outline text-[11px] mt-0.5 flex items-center gap-2">
          ${lead.email ? `<span>${escapeHTML(lead.email)}</span>` : ''}
          ${lead.whatsapp ? `<span class="text-secondary flex items-center gap-0.5"><span class="material-symbols-outlined text-[12px]">chat</span> ${escapeHTML(lead.whatsapp)}</span>` : ''}
        </div>
      </td>
      <td class="p-3 text-on-surface-variant text-sm">
        ${escapeHTML(lead.niche || 'Geral')}
        ${lead.city ? `<div class="text-[11px] text-outline">${escapeHTML(lead.city)}</div>` : ''}
      </td>
      <td class="p-3">
        ${getStatusBadge(lead.status)}
      </td>
      <td class="p-3 text-right font-mono-md text-sm text-on-surface">
        ${lead.estimatedValue ? formatCurrency(lead.estimatedValue) : '<span class="text-outline italic text-xs">A definir</span>'}
      </td>
      <td class="p-3 text-right">
        <div class="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          ${lead.status !== 'Fechado' ? `
            <button class="px-2 py-1 bg-secondary/10 hover:bg-secondary/20 text-secondary rounded text-xs border border-secondary/20 font-medium transition-colors" title="Converter em Cliente" onclick="window.convertLeadToClient('${lead.id}')">
              Converter
            </button>
          ` : `
            <span class="text-xs text-green-400 flex items-center gap-1 font-medium"><span class="material-symbols-outlined text-[14px]">check_circle</span> Cliente</span>
          `}
          <button class="p-1 text-outline hover:text-on-surface rounded hover:bg-surface-container" onclick="window.editLeadModal('${lead.id}')" title="Editar">
            <span class="material-symbols-outlined text-[18px]">edit</span>
          </button>
          <button class="p-1 text-outline hover:text-rose-400 rounded hover:bg-surface-container" onclick="window.deleteLeadConfirm('${lead.id}', '${escapeHTML(lead.companyName)}')" title="Excluir">
            <span class="material-symbols-outlined text-[18px]">delete</span>
          </button>
        </div>
      </td>
    </tr>
  `).join('');
}

function renderKanbanView(leads) {
  const container = document.getElementById('leads-kanban-board');
  if (!container) return;

  const columns = [
    { title: 'Novo', status: 'Novo', color: 'bg-blue-400' },
    { title: 'Pesquisar', status: 'Pesquisar', color: 'bg-purple-400' },
    { title: 'Demo Pendente', status: 'Demo Pendente', color: 'bg-amber-400' },
    { title: 'Contato Enviado', status: 'Contato Enviado', color: 'bg-cyan-400' },
    { title: 'Interessado', status: 'Interessado', color: 'bg-teal-400' },
    { title: 'Proposta Enviada', status: 'Proposta Enviada', color: 'bg-violet-400' },
    { title: 'Negociação', status: 'Negociação', color: 'bg-emerald-400' },
    { title: 'Fechado', status: 'Fechado', color: 'bg-green-400' }
  ];

  container.innerHTML = columns.map(col => {
    const colLeads = leads.filter(l => l.status === col.status);
    const colTotal = colLeads.reduce((sum, l) => sum + (Number(l.estimatedValue) || 0), 0);

    return `
      <div class="min-w-[300px] w-[300px] bg-surface-container-low border border-outline-variant/50 rounded-xl flex flex-col h-full max-h-full shrink-0 shadow-sm" ondragover="event.preventDefault()" ondrop="window.dropLead(event, '${col.status}')">
        <div class="p-3 border-b border-outline-variant/40 flex justify-between items-center bg-surface-container-low rounded-t-xl shrink-0">
          <h3 class="font-label-md text-label-md text-on-surface flex items-center gap-2 font-medium">
            <span class="w-2.5 h-2.5 rounded-full ${col.color}"></span>
            ${col.title}
            <span class="text-outline ml-1 font-normal text-xs bg-surface-container px-1.5 py-0.2 rounded-full">${colLeads.length}</span>
          </h3>
          <button class="text-outline hover:text-on-surface p-1 rounded hover:bg-surface-container" onclick="window.openNewLeadModalWithStatus('${col.status}')">
            <span class="material-symbols-outlined text-[16px]">add</span>
          </button>
        </div>

        <div class="p-3 flex-1 overflow-y-auto flex flex-col gap-3">
          ${colLeads.length === 0 ? `
            <div class="py-8 text-center text-outline text-xs border border-dashed border-outline-variant/30 rounded-lg">
              Solte leads aqui
            </div>
          ` : colLeads.map(lead => `
            <div class="bg-surface-container p-3.5 rounded-lg border border-outline-variant shadow-sm hover:border-outline hover:bg-surface-container-highest transition-all cursor-grab active:cursor-grabbing group"
                 draggable="true"
                 ondragstart="event.dataTransfer.setData('text/plain', '${lead.id}')"
                 onclick="window.editLeadModal('${lead.id}')">
              
              <div class="flex justify-between items-start mb-1.5">
                <span class="text-[10px] font-semibold uppercase tracking-wider text-outline bg-surface-container-high px-1.5 py-0.5 rounded">${escapeHTML(lead.niche || 'Geral')}</span>
                <span class="material-symbols-outlined text-[16px] text-outline opacity-0 group-hover:opacity-100 transition-opacity">drag_indicator</span>
              </div>

              <h4 class="font-body-md text-body-md font-semibold text-on-surface leading-tight mb-2">${escapeHTML(lead.companyName)}</h4>
              
              ${lead.nextAction ? `
                <div class="flex items-center gap-1.5 text-xs text-amber-400 mb-2">
                  <span class="material-symbols-outlined text-[14px]">event</span>
                  <span class="truncate">${escapeHTML(lead.nextAction)}</span>
                </div>
              ` : ''}

              <div class="flex justify-between items-center mt-2 pt-2.5 border-t border-outline-variant/30 text-xs">
                <span class="text-outline text-[11px]">${lead.city || 'Sem cidade'}</span>
                <span class="font-mono-md text-primary font-semibold">
                  ${lead.estimatedValue ? formatCurrency(lead.estimatedValue) : 'A definir'}
                </span>
              </div>
            </div>
          `).join('')}
        </div>

        ${colTotal > 0 ? `
          <div class="p-2 border-t border-outline-variant/30 text-right bg-surface-container-lowest/50 rounded-b-xl px-3">
            <span class="text-[11px] text-outline">Total est.: </span>
            <span class="font-mono-md text-xs text-on-surface font-medium">${formatCurrency(colTotal)}</span>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

// Global Drag and Drop handler for Kanban
window.dropLead = async function(e, targetStatus) {
  e.preventDefault();
  const leadId = e.dataTransfer.getData('text/plain');
  if (!leadId) return;

  try {
    await updateDocument('leads', leadId, { status: targetStatus });
    showToast(`Lead movido para "${targetStatus}"`, 'info');
  } catch (error) {
    showToast('Erro ao atualizar status do lead.', 'error');
  }
};

function initLeadFormHandlers() {
  const form = document.getElementById('form-lead');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById('lead-form-id').value;
      const data = {
        companyName: document.getElementById('lead-company').value.trim(),
        niche: document.getElementById('lead-niche').value.trim(),
        instagram: document.getElementById('lead-instagram').value.trim(),
        whatsapp: document.getElementById('lead-whatsapp').value.trim(),
        email: document.getElementById('lead-email').value.trim(),
        city: document.getElementById('lead-city').value.trim(),
        currentSite: document.getElementById('lead-current-site').value.trim(),
        status: document.getElementById('lead-status').value,
        origin: document.getElementById('lead-origin').value.trim(),
        estimatedValue: Number(document.getElementById('lead-value').value) || 0,
        nextAction: document.getElementById('lead-next-action').value.trim(),
        notes: document.getElementById('lead-notes').value.trim()
      };

      try {
        if (id) {
          await updateDocument('leads', id, data);
          showToast('Lead atualizado com sucesso!', 'success');
        } else {
          await createDocument('leads', data);
          showToast('Lead cadastrado com sucesso!', 'success');
        }
        closeModal('modal-lead');
      } catch (error) {
        showToast('Erro ao salvar lead.', 'error');
      }
    };
  }
}

// Global UI functions for Lead Modals & Conversions
window.openNewLeadModal = function() {
  document.getElementById('form-lead').reset();
  document.getElementById('lead-form-id').value = '';
  document.getElementById('modal-lead-title').textContent = 'Novo Lead';
  document.getElementById('lead-status').value = 'Novo';
  openModal('modal-lead');
};

window.openNewLeadModalWithStatus = function(status) {
  window.openNewLeadModal();
  document.getElementById('lead-status').value = status;
};

window.editLeadModal = function(id) {
  const lead = allLeads.find(l => l.id === id);
  if (!lead) return;

  document.getElementById('lead-form-id').value = lead.id;
  document.getElementById('lead-company').value = lead.companyName || '';
  document.getElementById('lead-niche').value = lead.niche || '';
  document.getElementById('lead-instagram').value = lead.instagram || '';
  document.getElementById('lead-whatsapp').value = lead.whatsapp || '';
  document.getElementById('lead-email').value = lead.email || '';
  document.getElementById('lead-city').value = lead.city || '';
  document.getElementById('lead-current-site').value = lead.currentSite || '';
  document.getElementById('lead-status').value = lead.status || 'Novo';
  document.getElementById('lead-origin').value = lead.origin || '';
  document.getElementById('lead-value').value = lead.estimatedValue || '';
  document.getElementById('lead-next-action').value = lead.nextAction || '';
  document.getElementById('lead-notes').value = lead.notes || '';

  document.getElementById('modal-lead-title').textContent = 'Editar Lead';
  openModal('modal-lead');
};

window.deleteLeadConfirm = async function(id, name) {
  if (confirm(`Tem certeza que deseja excluir o lead "${name}"?`)) {
    try {
      await deleteDocument('leads', id);
      showToast('Lead excluído!', 'info');
    } catch (error) {
      showToast('Erro ao excluir lead.', 'error');
    }
  }
};

window.convertLeadToClient = async function(leadId) {
  const lead = allLeads.find(l => l.id === leadId);
  if (!lead) return;

  if (confirm(`Deseja converter "${lead.companyName}" em um Cliente oficial?`)) {
    try {
      // 1. Create client document
      const clientData = {
        companyName: lead.companyName,
        responsibleName: '',
        document: '',
        phone: lead.whatsapp || '',
        whatsapp: lead.whatsapp || '',
        email: lead.email || '',
        address: lead.city || '',
        notes: `Convertido do Lead em ${new Date().toLocaleDateString('pt-BR')}. ${lead.notes || ''}`.trim(),
        status: 'Ativo',
        category: lead.niche || 'Geral',
        convertedFromLeadId: lead.id
      };

      const newClient = await createDocument('clients', clientData);

      // 2. Update lead status to Fechado and reference client
      await updateDocument('leads', lead.id, {
        status: 'Fechado',
        convertedClientId: newClient.id
      });

      showToast(`Lead convertido com sucesso em Cliente!`, 'success');
      
      // Navigate to clients page or open client detail
      if (window.appNav) {
        window.appNav('clients');
      }
    } catch (error) {
      showToast('Erro na conversão do lead.', 'error');
    }
  }
};

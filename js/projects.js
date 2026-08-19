import { subscribeToCollection, createDocument, updateDocument, deleteDocument, getCollection } from './firestore.js';
import { formatCurrency, formatDate, daysUntil, escapeHTML, showToast, openModal, closeModal } from './utils.js';

export const PROJECT_STATUSES = [
  'Briefing',
  'Design',
  'Desenvolvimento',
  'Revisão',
  'Aguardando cliente',
  'Aprovado',
  'Publicado'
];

let allProjects = [];
let allClients = [];
let unsubscribeProjects = null;
let unsubscribeClients = null;
let projectSearchQuery = '';
let projectStatusFilter = 'ALL';

export function initProjects() {
  cleanupProjects();

  const searchInput = document.getElementById('projects-search');
  const statusSelect = document.getElementById('projects-status-filter');

  if (searchInput) {
    searchInput.oninput = (e) => {
      projectSearchQuery = e.target.value.toLowerCase().trim();
      renderProjects();
    };
  }
  if (statusSelect) {
    statusSelect.onchange = (e) => {
      projectStatusFilter = e.target.value;
      renderProjects();
    };
  }

  unsubscribeProjects = subscribeToCollection('projects', (data) => {
    allProjects = data;
    renderProjects();
  });

  unsubscribeClients = subscribeToCollection('clients', (data) => {
    allClients = data;
    populateClientSelects();
    renderProjects();
  });

  initProjectFormHandlers();
}

export function cleanupProjects() {
  if (typeof unsubscribeProjects === 'function') unsubscribeProjects();
  if (typeof unsubscribeClients === 'function') unsubscribeClients();
}

function populateClientSelects() {
  const selects = document.querySelectorAll('.client-select-dropdown');
  selects.forEach(select => {
    const currentVal = select.value;
    select.innerHTML = '<option value="">Selecione um Cliente</option>' +
      allClients.map(c => `<option value="${c.id}">${escapeHTML(c.companyName)}</option>`).join('');
    if (currentVal) select.value = currentVal;
  });
}

function renderProjects() {
  const container = document.getElementById('projects-grid-container');
  if (!container) return;

  const filtered = allProjects.filter(p => {
    const matchSearch = !projectSearchQuery ||
      (p.title && p.title.toLowerCase().includes(projectSearchQuery)) ||
      (p.type && p.type.toLowerCase().includes(projectSearchQuery));
    const matchStatus = projectStatusFilter === 'ALL' || p.status === projectStatusFilter;
    return matchSearch && matchStatus;
  });

  const countEl = document.getElementById('projects-count-text');
  if (countEl) {
    countEl.textContent = `Total: ${filtered.length} projetos`;
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-12 text-center text-outline bg-surface-container rounded-xl border border-outline-variant">
        <span class="material-symbols-outlined text-4xl mb-2 text-outline-variant">devices</span>
        <p class="text-base font-medium">Nenhum projeto encontrado.</p>
        <button onclick="window.openNewProjectModal()" class="mt-4 px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-medium hover:brightness-110 transition-all">
          Criar Novo Projeto
        </button>
      </div>
    `;
    return;
  }

  const clientMap = new Map(allClients.map(c => [c.id, c.companyName]));

  container.innerHTML = filtered.map(p => {
    const clientName = clientMap.get(p.clientId) || 'Cliente avulso';
    const daysLeft = daysUntil(p.deadline);

    return `
      <div class="bg-surface-container border border-outline-variant rounded-xl p-5 hover:border-outline transition-all flex flex-col justify-between group">
        <div>
          <div class="flex justify-between items-start mb-3">
            <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusClass(p.status)}">
              ${escapeHTML(p.status || 'Briefing')}
            </span>
            <span class="font-mono-md text-sm font-bold text-on-surface">${formatCurrency(p.value)}</span>
          </div>

          <h3 class="font-headline-sm text-lg font-bold text-on-surface group-hover:text-primary transition-colors cursor-pointer" onclick="window.editProjectModal('${p.id}')">
            ${escapeHTML(p.title)}
          </h3>
          <div class="text-xs text-outline mt-0.5 flex items-center gap-1.5">
            <span class="material-symbols-outlined text-[14px]">corporate_fare</span>
            <span>${escapeHTML(clientName)}</span>
          </div>

          <p class="text-xs text-on-surface-variant mt-3 line-clamp-2">${escapeHTML(p.description || 'Sem descrição cadastrada.')}</p>

          <!-- Progress Bar -->
          <div class="mt-4 space-y-1">
            <div class="flex justify-between text-xs text-outline">
              <span>Progresso</span>
              <span class="font-mono-md text-on-surface font-semibold">${p.progress || 0}%</span>
            </div>
            <div class="w-full bg-surface-container-high h-2 rounded-full overflow-hidden">
              <div class="bg-primary h-full transition-all duration-300" style="width: ${p.progress || 0}%"></div>
            </div>
          </div>
        </div>

        <div class="mt-5 pt-3 border-t border-outline-variant/30 flex justify-between items-center text-xs">
          <div class="text-outline">
            ${p.deadline ? `
              <span class="flex items-center gap-1 ${daysLeft !== null && daysLeft <= 3 ? 'text-rose-400 font-bold' : ''}">
                <span class="material-symbols-outlined text-[14px]">calendar_today</span>
                ${formatDate(p.deadline)} (${daysLeft !== null ? `${daysLeft}d` : '-'})
              </span>
            ` : 'Sem prazo'}
          </div>

          <div class="flex items-center gap-1">
            ${p.previewUrl ? `
              <a href="${p.previewUrl}" target="_blank" class="p-1 text-outline hover:text-primary rounded hover:bg-surface-container-high" title="Ver Preview">
                <span class="material-symbols-outlined text-[18px]">open_in_new</span>
              </a>
            ` : ''}
            ${p.repositoryUrl ? `
              <a href="${p.repositoryUrl}" target="_blank" class="p-1 text-outline hover:text-on-surface rounded hover:bg-surface-container-high" title="Repositório">
                <span class="material-symbols-outlined text-[18px]">code</span>
              </a>
            ` : ''}
            <button onclick="window.editProjectModal('${p.id}')" class="p-1 text-outline hover:text-on-surface rounded hover:bg-surface-container-high" title="Editar">
              <span class="material-symbols-outlined text-[18px]">edit</span>
            </button>
            <button onclick="window.deleteProjectConfirm('${p.id}', '${escapeHTML(p.title)}')" class="p-1 text-outline hover:text-rose-400 rounded hover:bg-surface-container-high" title="Excluir">
              <span class="material-symbols-outlined text-[18px]">delete</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function getStatusClass(status) {
  switch (status) {
    case 'Briefing': return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
    case 'Design': return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
    case 'Desenvolvimento': return 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20';
    case 'Revisão': return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
    case 'Aguardando cliente': return 'bg-orange-500/10 text-orange-400 border-orange-500/20';
    case 'Aprovado': return 'bg-teal-500/10 text-teal-400 border-teal-500/20';
    case 'Publicado': return 'bg-secondary/15 text-secondary border-secondary/30';
    default: return 'bg-surface-container-high text-outline border-outline-variant';
  }
}

function initProjectFormHandlers() {
  const form = document.getElementById('form-project');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById('project-form-id').value;
      const data = {
        title: document.getElementById('project-title').value.trim(),
        clientId: document.getElementById('project-client-id').value,
        type: document.getElementById('project-type').value.trim(),
        value: Number(document.getElementById('project-value').value) || 0,
        status: document.getElementById('project-status').value,
        progress: Number(document.getElementById('project-progress').value) || 0,
        deadline: document.getElementById('project-deadline').value,
        repositoryUrl: document.getElementById('project-repo').value.trim(),
        previewUrl: document.getElementById('project-preview').value.trim(),
        description: document.getElementById('project-desc').value.trim()
      };

      try {
        if (id) {
          await updateDocument('projects', id, data);
          showToast('Projeto atualizado!', 'success');
        } else {
          await createDocument('projects', data);
          showToast('Projeto criado!', 'success');
        }
        closeModal('modal-project');
      } catch (error) {
        showToast('Erro ao salvar projeto.', 'error');
      }
    };
  }
}

window.openNewProjectModal = function() {
  document.getElementById('form-project').reset();
  document.getElementById('project-form-id').value = '';
  document.getElementById('modal-project-title').textContent = 'Novo Projeto';
  document.getElementById('project-status').value = 'Briefing';
  document.getElementById('project-progress').value = '0';
  document.getElementById('project-progress-val').textContent = '0%';
  openModal('modal-project');
};

window.openNewProjectForClient = function(clientId) {
  window.openNewProjectModal();
  document.getElementById('project-client-id').value = clientId;
};

window.editProjectModal = function(id) {
  const p = allProjects.find(item => item.id === id);
  if (!p) return;

  document.getElementById('project-form-id').value = p.id;
  document.getElementById('project-title').value = p.title || '';
  document.getElementById('project-client-id').value = p.clientId || '';
  document.getElementById('project-type').value = p.type || 'Landing Page';
  document.getElementById('project-value').value = p.value || '';
  document.getElementById('project-status').value = p.status || 'Briefing';
  document.getElementById('project-progress').value = p.progress || 0;
  document.getElementById('project-progress-val').textContent = `${p.progress || 0}%`;
  document.getElementById('project-deadline').value = p.deadline || '';
  document.getElementById('project-repo').value = p.repositoryUrl || '';
  document.getElementById('project-preview').value = p.previewUrl || '';
  document.getElementById('project-desc').value = p.description || '';

  document.getElementById('modal-project-title').textContent = 'Editar Projeto';
  openModal('modal-project');
};

window.deleteProjectConfirm = async function(id, title) {
  if (confirm(`Deseja excluir o projeto "${title}"?`)) {
    try {
      await deleteDocument('projects', id);
      showToast('Projeto excluído!', 'info');
    } catch (e) {
      showToast('Erro ao excluir projeto.', 'error');
    }
  }
};

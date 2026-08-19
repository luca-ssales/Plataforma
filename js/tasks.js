import { subscribeToCollection, createDocument, updateDocument, deleteDocument } from './firestore.js';
import { formatDate, daysUntil, escapeHTML, showToast, openModal, closeModal } from './utils.js';

let allTasks = [];
let allClients = [];
let allProjects = [];
let unsubscribe = null;
let currentTaskFilter = 'PENDING';
let currentPriorityFilter = 'ALL';

export function initTasks() {
  cleanupTasks();

  const filterSelect = document.getElementById('tasks-status-filter');
  const prioritySelect = document.getElementById('tasks-priority-filter');

  if (filterSelect) {
    filterSelect.onchange = (e) => {
      currentTaskFilter = e.target.value;
      renderTasks();
    };
  }

  if (prioritySelect) {
    prioritySelect.onchange = (e) => {
      currentPriorityFilter = e.target.value;
      renderTasks();
    };
  }

  subscribeToCollection('clients', (data) => {
    allClients = data;
    populateTaskClientSelect();
    renderTasks();
  });

  subscribeToCollection('projects', (data) => {
    allProjects = data;
    populateTaskProjectSelect();
  });

  unsubscribe = subscribeToCollection('tasks', (data) => {
    allTasks = data;
    renderTasks();
  });

  initTaskFormHandlers();
}

export function cleanupTasks() {
  if (typeof unsubscribe === 'function') unsubscribe();
}

function populateTaskClientSelect() {
  const select = document.getElementById('task-client-id');
  if (!select) return;
  const currentVal = select.value;
  select.innerHTML = '<option value="">Sem Cliente Vinculado</option>' +
    allClients.map(c => `<option value="${c.id}">${escapeHTML(c.companyName)}</option>`).join('');
  if (currentVal) select.value = currentVal;
}

function populateTaskProjectSelect() {
  const select = document.getElementById('task-project-id');
  if (!select) return;
  const currentVal = select.value;
  select.innerHTML = '<option value="">Sem Projeto Vinculado</option>' +
    allProjects.map(p => `<option value="${p.id}">${escapeHTML(p.title)}</option>`).join('');
  if (currentVal) select.value = currentVal;
}

function renderTasks() {
  const container = document.getElementById('tasks-list-container');
  if (!container) return;

  const countEl = document.getElementById('tasks-count-text');
  const pendingCount = allTasks.filter(t => t.status !== 'Concluída').length;
  if (countEl) countEl.textContent = `${pendingCount} tarefas pendentes`;

  const filtered = allTasks.filter(t => {
    const isDone = t.status === 'Concluída';
    const matchStatus = currentTaskFilter === 'ALL' || (currentTaskFilter === 'PENDING' ? !isDone : isDone);
    const matchPriority = currentPriorityFilter === 'ALL' || t.priority === currentPriorityFilter;
    return matchStatus && matchPriority;
  });

  const priorityWeight = { 'Urgente': 4, 'Alta': 3, 'Normal': 2, 'Baixa': 1 };
  filtered.sort((a, b) => {
    if (a.status === 'Concluída' && b.status !== 'Concluída') return 1;
    if (a.status !== 'Concluída' && b.status === 'Concluída') return -1;
    return (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="py-12 text-center text-outline bg-surface-container rounded-xl border border-outline-variant">
        <span class="material-symbols-outlined text-4xl mb-2 text-outline-variant">check_circle</span>
        <p class="text-base font-medium">Tudo em dia! Nenhuma tarefa correspondente.</p>
        <button onclick="window.openNewTaskModal()" class="mt-4 px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-medium hover:brightness-110 transition-all">
          Criar Nova Tarefa
        </button>
      </div>
    `;
    return;
  }

  const clientMap = new Map(allClients.map(c => [c.id, c.companyName]));
  const projectMap = new Map(allProjects.map(p => [p.id, p.title]));

  container.innerHTML = filtered.map(t => {
    const isDone = t.status === 'Concluída';
    const clientName = clientMap.get(t.clientId);
    const projectName = projectMap.get(t.projectId);
    const days = daysUntil(t.dueDate);

    const priorityClass = t.priority === 'Urgente'
      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
      : t.priority === 'Alta'
      ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
      : t.priority === 'Normal'
      ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
      : 'bg-surface-container-high text-outline border-outline-variant';

    return `
      <div class="bg-surface-container border border-outline-variant rounded-xl p-4 flex items-center justify-between hover:border-outline transition-all group ${isDone ? 'opacity-50' : ''}">
        <div class="flex items-start gap-3.5 flex-1 min-w-0">
          <button onclick="window.toggleTaskStatusFromList('${t.id}', '${t.status}')" class="mt-0.5 w-5 h-5 rounded border border-outline flex items-center justify-center shrink-0 ${isDone ? 'bg-primary border-primary text-on-primary' : 'hover:border-primary'} transition-colors">
            ${isDone ? '<span class="material-symbols-outlined text-[14px]">check</span>' : ''}
          </button>

          <div class="min-w-0 flex-1">
            <h4 class="font-medium text-sm text-on-surface leading-tight ${isDone ? 'line-through text-outline' : ''}">${escapeHTML(t.title)}</h4>
            ${t.description ? `<p class="text-xs text-outline mt-1 line-clamp-1">${escapeHTML(t.description)}</p>` : ''}
            
            <div class="flex flex-wrap items-center gap-2 mt-2 text-xs">
              <span class="px-2 py-0.5 rounded text-[10px] font-bold border ${priorityClass}">
                ${escapeHTML(t.priority || 'Normal')}
              </span>
              
              ${clientName ? `
                <span class="text-outline flex items-center gap-1">
                  <span class="material-symbols-outlined text-[13px]">corporate_fare</span>
                  ${escapeHTML(clientName)}
                </span>
              ` : ''}

              ${projectName ? `
                <span class="text-primary flex items-center gap-1">
                  <span class="material-symbols-outlined text-[13px]">assignment</span>
                  ${escapeHTML(projectName)}
                </span>
              ` : ''}

              ${t.dueDate ? `
                <span class="text-outline flex items-center gap-1 ${days !== null && days <= 1 && !isDone ? 'text-rose-400 font-bold' : ''}">
                  <span class="material-symbols-outlined text-[13px]">calendar_today</span>
                  ${formatDate(t.dueDate)} ${days !== null ? `(${days}d)` : ''}
                </span>
              ` : ''}
            </div>
          </div>
        </div>

        <div class="flex items-center gap-1 shrink-0 ml-3">
          <button onclick="window.editTaskModal('${t.id}')" class="p-1.5 text-outline hover:text-on-surface rounded hover:bg-surface-container-high" title="Editar">
            <span class="material-symbols-outlined text-[18px]">edit</span>
          </button>
          <button onclick="window.deleteTaskConfirm('${t.id}', '${escapeHTML(t.title)}')" class="p-1.5 text-outline hover:text-rose-400 rounded hover:bg-surface-container-high" title="Excluir">
            <span class="material-symbols-outlined text-[18px]">delete</span>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function initTaskFormHandlers() {
  const form = document.getElementById('form-task');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById('task-form-id').value;
      const data = {
        title: document.getElementById('task-title').value.trim(),
        clientId: document.getElementById('task-client-id').value,
        projectId: document.getElementById('task-project-id').value,
        dueDate: document.getElementById('task-due-date').value,
        priority: document.getElementById('task-priority').value,
        status: document.getElementById('task-status').value,
        description: document.getElementById('task-desc').value.trim()
      };

      try {
        if (id) {
          await updateDocument('tasks', id, data);
          showToast('Tarefa atualizada!', 'success');
        } else {
          await createDocument('tasks', data);
          showToast('Tarefa criada!', 'success');
        }
        closeModal('modal-task');
      } catch (error) {
        showToast('Erro ao salvar tarefa.', 'error');
      }
    };
  }
}

window.toggleTaskStatusFromList = async function(id, curStatus) {
  const next = curStatus === 'Concluída' ? 'Pendente' : 'Concluída';
  try {
    await updateDocument('tasks', id, { status: next });
    showToast(next === 'Concluída' ? 'Tarefa concluída!' : 'Tarefa reaberta.', 'info');
  } catch (e) {
    showToast('Erro ao alterar status.', 'error');
  }
};

window.openNewTaskModal = function() {
  document.getElementById('form-task').reset();
  document.getElementById('task-form-id').value = '';
  document.getElementById('modal-task-title').textContent = 'Nova Tarefa';
  document.getElementById('task-priority').value = 'Normal';
  document.getElementById('task-status').value = 'Pendente';
  openModal('modal-task');
};

window.editTaskModal = function(id) {
  const t = allTasks.find(item => item.id === id);
  if (!t) return;

  document.getElementById('task-form-id').value = t.id;
  document.getElementById('task-title').value = t.title || '';
  document.getElementById('task-client-id').value = t.clientId || '';
  document.getElementById('task-project-id').value = t.projectId || '';
  document.getElementById('task-due-date').value = t.dueDate || '';
  document.getElementById('task-priority').value = t.priority || 'Normal';
  document.getElementById('task-status').value = t.status || 'Pendente';
  document.getElementById('task-desc').value = t.description || '';

  document.getElementById('modal-task-title').textContent = 'Editar Tarefa';
  openModal('modal-task');
};

window.deleteTaskConfirm = async function(id, title) {
  if (confirm(`Deseja excluir a tarefa "${title}"?`)) {
    try {
      await deleteDocument('tasks', id);
      showToast('Tarefa excluída!', 'info');
    } catch (e) {
      showToast('Erro ao excluir tarefa.', 'error');
    }
  }
};

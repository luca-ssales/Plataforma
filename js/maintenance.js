import { subscribeToCollection, createDocument, updateDocument, deleteDocument, getCollection } from './firestore.js';
import { formatCurrency, formatDate, escapeHTML, showToast, openModal, closeModal } from './utils.js';

let allPlans = [];
let allClients = [];
let unsubscribe = null;

export function initMaintenance() {
  cleanupMaintenance();

  subscribeToCollection('clients', (data) => {
    allClients = data;
    populateMaintenanceClientSelect();
    renderMaintenance();
  });

  unsubscribe = subscribeToCollection('maintenancePlans', (data) => {
    allPlans = data;
    renderMaintenance();
  });

  initMaintenanceFormHandlers();
}

export function cleanupMaintenance() {
  if (typeof unsubscribe === 'function') unsubscribe();
}

function populateMaintenanceClientSelect() {
  const select = document.getElementById('maint-client-id');
  if (!select) return;
  const currentVal = select.value;
  select.innerHTML = '<option value="">Selecione o Cliente</option>' +
    allClients.map(c => `<option value="${c.id}">${escapeHTML(c.companyName)}</option>`).join('');
  if (currentVal) select.value = currentVal;
}

function renderMaintenance() {
  const container = document.getElementById('maintenance-grid-container');
  if (!container) return;

  const totalMRR = allPlans
    .filter(p => p.status === 'Ativo')
    .reduce((sum, p) => sum + (Number(p.monthlyValue) || 0), 0);

  const mrrEl = document.getElementById('maint-total-mrr');
  if (mrrEl) mrrEl.textContent = formatCurrency(totalMRR);

  const countEl = document.getElementById('maint-active-count');
  if (countEl) countEl.textContent = `${allPlans.filter(p => p.status === 'Ativo').length} planos ativos`;

  if (allPlans.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-12 text-center text-outline bg-surface-container rounded-xl border border-outline-variant">
        <span class="material-symbols-outlined text-4xl mb-2 text-outline-variant">engineering</span>
        <p class="text-base font-medium">Nenhum plano de manutenção ativo.</p>
        <button onclick="window.openNewMaintenancePlanModal()" class="mt-4 px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-medium hover:brightness-110 transition-all">
          Criar Plano de Manutenção
        </button>
      </div>
    `;
    return;
  }

  const clientMap = new Map(allClients.map(c => [c.id, c.companyName]));

  container.innerHTML = allPlans.map(p => {
    const clientName = clientMap.get(p.clientId) || 'Cliente';
    const percentUsed = Math.min(100, Math.round(((p.usedMinutes || 0) / (p.includedMinutes || 120)) * 100));

    return `
      <div class="bg-surface-container border border-outline-variant rounded-xl p-5 hover:border-outline transition-all flex flex-col justify-between group">
        <div>
          <div class="flex justify-between items-start mb-3">
            <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold border ${p.status === 'Ativo' ? 'bg-secondary/15 text-secondary border-secondary/30' : 'bg-surface-container-high text-outline border-outline-variant'}">
              ${escapeHTML(p.status || 'Ativo')}
            </span>
            <span class="font-mono-md text-base font-bold text-secondary">${formatCurrency(p.monthlyValue)}<span class="text-xs text-outline font-normal">/mês</span></span>
          </div>

          <h3 class="font-headline-sm text-base font-bold text-on-surface group-hover:text-primary transition-colors cursor-pointer" onclick="window.editMaintenancePlanModal('${p.id}')">
            ${escapeHTML(p.planName)}
          </h3>
          <p class="text-xs text-outline mt-1 flex items-center gap-1">
            <span class="material-symbols-outlined text-[14px]">corporate_fare</span>
            ${escapeHTML(clientName)}
          </p>

          <div class="mt-4 pt-3 border-t border-outline-variant/30 space-y-2">
            <div class="flex justify-between text-xs text-outline">
              <span>Franquia mensal</span>
              <span class="font-mono-md text-on-surface font-medium">${p.usedMinutes || 0} min / ${p.includedMinutes || 120} min</span>
            </div>
            <div class="w-full bg-surface-container-high h-2 rounded-full overflow-hidden">
              <div class="bg-primary h-full transition-all" style="width: ${percentUsed}%"></div>
            </div>
          </div>

          <div class="mt-3 text-xs text-outline flex justify-between">
            <span>Cobrança: <strong>Dia ${p.billingDay || 10}</strong></span>
            <span>Início: ${formatDate(p.startDate)}</span>
          </div>
        </div>

        <div class="mt-4 pt-3 border-t border-outline-variant/30 flex justify-between items-center text-xs">
          <button onclick="window.addMaintenanceRequestPrompt('${p.id}')" class="text-primary hover:underline flex items-center gap-1 font-medium">
            <span class="material-symbols-outlined text-[14px]">add_circle</span> Registrar Chamado
          </button>
          <div class="flex items-center gap-1">
            <button onclick="window.editMaintenancePlanModal('${p.id}')" class="p-1 text-outline hover:text-on-surface rounded hover:bg-surface-container-high" title="Editar">
              <span class="material-symbols-outlined text-[18px]">edit</span>
            </button>
            <button onclick="window.deleteMaintenancePlanConfirm('${p.id}', '${escapeHTML(p.planName)}')" class="p-1 text-outline hover:text-rose-400 rounded hover:bg-surface-container-high" title="Excluir">
              <span class="material-symbols-outlined text-[18px]">delete</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function initMaintenanceFormHandlers() {
  const form = document.getElementById('form-maintenance');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById('maint-form-id').value;
      const data = {
        planName: document.getElementById('maint-plan-name').value.trim(),
        clientId: document.getElementById('maint-client-id').value,
        monthlyValue: Number(document.getElementById('maint-monthly-val').value) || 0,
        billingDay: Number(document.getElementById('maint-billing-day').value) || 10,
        includedMinutes: Number(document.getElementById('maint-included-mins').value) || 120,
        usedMinutes: Number(document.getElementById('maint-used-mins').value) || 0,
        status: document.getElementById('maint-status').value,
        startDate: document.getElementById('maint-start-date').value
      };

      try {
        if (id) {
          await updateDocument('maintenancePlans', id, data);
          showToast('Plano atualizado!', 'success');
        } else {
          await createDocument('maintenancePlans', { ...data, requestHistory: [] });
          showToast('Plano de manutenção criado!', 'success');
        }
        closeModal('modal-maintenance');
      } catch (error) {
        showToast('Erro ao salvar plano.', 'error');
      }
    };
  }
}

window.openNewMaintenancePlanModal = function() {
  document.getElementById('form-maintenance').reset();
  document.getElementById('maint-form-id').value = '';
  document.getElementById('modal-maintenance-title').textContent = 'Novo Plano de Manutenção';
  document.getElementById('maint-status').value = 'Ativo';
  document.getElementById('maint-billing-day').value = '10';
  document.getElementById('maint-included-mins').value = '120';
  document.getElementById('maint-used-mins').value = '0';
  openModal('modal-maintenance');
};

window.openMaintenancePlanModal = function(clientId, planId) {
  if (planId) {
    window.editMaintenancePlanModal(planId);
  } else {
    window.openNewMaintenancePlanModal();
    if (clientId) document.getElementById('maint-client-id').value = clientId;
  }
};

window.editMaintenancePlanModal = function(id) {
  const p = allPlans.find(item => item.id === id);
  if (!p) return;

  document.getElementById('maint-form-id').value = p.id;
  document.getElementById('maint-plan-name').value = p.planName || '';
  document.getElementById('maint-client-id').value = p.clientId || '';
  document.getElementById('maint-monthly-val').value = p.monthlyValue || '';
  document.getElementById('maint-billing-day').value = p.billingDay || 10;
  document.getElementById('maint-included-mins').value = p.includedMinutes || 120;
  document.getElementById('maint-used-mins').value = p.usedMinutes || 0;
  document.getElementById('maint-status').value = p.status || 'Ativo';
  document.getElementById('maint-start-date').value = p.startDate || '';

  document.getElementById('modal-maintenance-title').textContent = 'Editar Plano de Manutenção';
  openModal('modal-maintenance');
};

window.addMaintenanceRequestPrompt = async function(planId) {
  const desc = prompt('Descreva a solicitação ou chamado técnico atendido:');
  if (!desc) return;
  const minsStr = prompt('Tempo gasto (em minutos):', '30');
  const minutes = Number(minsStr) || 30;

  try {
    const plan = allPlans.find(p => p.id === planId);
    if (!plan) return;

    const history = plan.requestHistory || [];
    history.unshift({
      description: desc,
      minutes: minutes,
      date: new Date().toISOString(),
      status: 'Concluído'
    });

    const newUsed = (Number(plan.usedMinutes) || 0) + minutes;

    await updateDocument('maintenancePlans', planId, {
      usedMinutes: newUsed,
      requestHistory: history
    });

    showToast('Chamado registrado no plano de manutenção!', 'success');
  } catch (e) {
    showToast('Erro ao registrar chamado.', 'error');
  }
};

window.deleteMaintenancePlanConfirm = async function(id, name) {
  if (confirm(`Deseja excluir o plano "${name}"?`)) {
    try {
      await deleteDocument('maintenancePlans', id);
      showToast('Plano excluído!', 'info');
    } catch (e) {
      showToast('Erro ao excluir plano.', 'error');
    }
  }
};

import { subscribeToCollection, createDocument, updateDocument, deleteDocument } from './firestore.js';
import { formatCurrency, formatDate, daysUntil, escapeHTML, showToast, openModal, closeModal } from './utils.js';

let allPayments = [];
let allClients = [];
let unsubscribe = null;
let currentStatusFilter = 'ALL';
let currentTypeFilter = 'ALL';

export function initFinance() {
  cleanupFinance();

  const statusFilter = document.getElementById('finance-status-filter');
  const typeFilter = document.getElementById('finance-type-filter');

  if (statusFilter) {
    statusFilter.onchange = (e) => {
      currentStatusFilter = e.target.value;
      renderFinance();
    };
  }

  if (typeFilter) {
    typeFilter.onchange = (e) => {
      currentTypeFilter = e.target.value;
      renderFinance();
    };
  }

  subscribeToCollection('clients', (data) => {
    allClients = data;
    populateFinanceClientSelect();
    renderFinance();
  });

  unsubscribe = subscribeToCollection('payments', (data) => {
    allPayments = data;
    renderFinance();
  });

  initFinanceFormHandlers();
}

export function cleanupFinance() {
  if (typeof unsubscribe === 'function') unsubscribe();
}

function populateFinanceClientSelect() {
  const select = document.getElementById('payment-client-id');
  if (!select) return;
  const currentVal = select.value;
  select.innerHTML = '<option value="">Selecione o Cliente</option>' +
    allClients.map(c => `<option value="${c.id}">${escapeHTML(c.companyName)}</option>`).join('');
  if (currentVal) select.value = currentVal;
}

function renderFinance() {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  let monthlyPaid = 0;
  let totalPaid = 0;
  let totalPending = 0;
  let totalOverdue = 0;

  allPayments.forEach(p => {
    const val = Number(p.value) || 0;
    if (p.status === 'Pago') {
      totalPaid += val;
      if (p.paidAt) {
        const d = new Date(p.paidAt);
        if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
          monthlyPaid += val;
        }
      }
    } else {
      totalPending += val;
      const days = daysUntil(p.dueDate);
      if (days !== null && days < 0) {
        totalOverdue += val;
      }
    }
  });

  // Update top cards
  const mPaidEl = document.getElementById('fin-card-month');
  if (mPaidEl) mPaidEl.textContent = formatCurrency(monthlyPaid);

  const tPaidEl = document.getElementById('fin-card-total');
  if (tPaidEl) tPaidEl.textContent = formatCurrency(totalPaid);

  const tPendingEl = document.getElementById('fin-card-pending');
  if (tPendingEl) tPendingEl.textContent = formatCurrency(totalPending);

  const tOverdueEl = document.getElementById('fin-card-overdue');
  if (tOverdueEl) tOverdueEl.textContent = formatCurrency(totalOverdue);

  // Render Table
  const tbody = document.getElementById('finance-table-body');
  if (!tbody) return;

  const filtered = allPayments.filter(p => {
    const matchStatus = currentStatusFilter === 'ALL' || p.status === currentStatusFilter;
    const matchType = currentTypeFilter === 'ALL' || p.type === currentTypeFilter;
    return matchStatus && matchType;
  }).sort((a, b) => new Date(b.dueDate || b.createdAt) - new Date(a.dueDate || a.createdAt));

  const clientMap = new Map(allClients.map(c => [c.id, c.companyName]));

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="p-8 text-center text-outline">
          <span class="material-symbols-outlined text-3xl mb-1 text-outline-variant">payments</span>
          <p class="text-sm">Nenhum registro financeiro encontrado.</p>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(pay => {
    const clientName = clientMap.get(pay.clientId) || 'Avulso';
    const isPaid = pay.status === 'Pago';
    const days = daysUntil(pay.dueDate);
    const isOverdue = !isPaid && days !== null && days < 0;

    let statusBadge = isPaid
      ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-secondary/10 text-secondary border border-secondary/20">Pago</span>'
      : isOverdue
      ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30">Atrasado</span>'
      : '<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">Pendente</span>';

    return `
      <tr class="hover:bg-surface-container-high/40 transition-colors border-b border-outline-variant/30 text-sm">
        <td class="p-3">
          <div class="font-medium text-on-surface">${escapeHTML(pay.description)}</div>
          <div class="text-xs text-outline">${escapeHTML(clientName)}</div>
        </td>
        <td class="p-3 text-xs text-on-surface-variant">
          ${escapeHTML(pay.type || 'Serviço')}
        </td>
        <td class="p-3 text-xs font-mono-md">
          ${formatDate(pay.dueDate)}
          ${isOverdue ? `<div class="text-[10px] text-rose-400 font-bold">${Math.abs(days)}d de atraso</div>` : ''}
        </td>
        <td class="p-3 text-right font-mono-md font-bold text-on-surface">
          ${formatCurrency(pay.value)}
        </td>
        <td class="p-3">
          ${statusBadge}
        </td>
        <td class="p-3 text-xs text-outline font-mono-md">
          ${isPaid ? formatDate(pay.paidAt) : '-'}
        </td>
        <td class="p-3 text-right">
          <div class="flex items-center justify-end gap-1">
            ${!isPaid ? `
              <button onclick="window.markPaymentPaid('${pay.id}')" class="px-2.5 py-1 bg-secondary/15 hover:bg-secondary/25 text-secondary border border-secondary/25 rounded text-xs font-medium transition-colors">
                Marcar Pago
              </button>
            ` : ''}
            <button onclick="window.editPaymentModal('${pay.id}')" class="p-1 text-outline hover:text-on-surface rounded hover:bg-surface-container-high" title="Editar">
              <span class="material-symbols-outlined text-[18px]">edit</span>
            </button>
            <button onclick="window.deletePaymentConfirm('${pay.id}', '${escapeHTML(pay.description)}')" class="p-1 text-outline hover:text-rose-400 rounded hover:bg-surface-container-high" title="Excluir">
              <span class="material-symbols-outlined text-[18px]">delete</span>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function initFinanceFormHandlers() {
  const form = document.getElementById('form-payment');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById('payment-form-id').value;
      const status = document.getElementById('payment-status').value;
      const data = {
        description: document.getElementById('payment-desc').value.trim(),
        clientId: document.getElementById('payment-client-id').value,
        type: document.getElementById('payment-type').value,
        value: Number(document.getElementById('payment-value').value) || 0,
        dueDate: document.getElementById('payment-due-date').value,
        status: status,
        paidAt: status === 'Pago' ? (document.getElementById('payment-paid-date').value || new Date().toISOString()) : null,
        notes: document.getElementById('payment-notes').value.trim()
      };

      try {
        if (id) {
          await updateDocument('payments', id, data);
          showToast('Fatura atualizada!', 'success');
        } else {
          await createDocument('payments', data);
          showToast('Fatura lançada!', 'success');
        }
        closeModal('modal-payment');
      } catch (error) {
        showToast('Erro ao salvar fatura.', 'error');
      }
    };
  }
}

window.openNewPaymentModal = function() {
  document.getElementById('form-payment').reset();
  document.getElementById('payment-form-id').value = '';
  document.getElementById('modal-payment-title').textContent = 'Nova Fatura';
  document.getElementById('payment-status').value = 'Pendente';
  document.getElementById('payment-type').value = 'Entrada';
  openModal('modal-payment');
};

window.openNewPaymentForClient = function(clientId) {
  window.openNewPaymentModal();
  document.getElementById('payment-client-id').value = clientId;
};

window.editPaymentModal = function(id) {
  const p = allPayments.find(item => item.id === id);
  if (!p) return;

  document.getElementById('payment-form-id').value = p.id;
  document.getElementById('payment-desc').value = p.description || '';
  document.getElementById('payment-client-id').value = p.clientId || '';
  document.getElementById('payment-type').value = p.type || 'Entrada';
  document.getElementById('payment-value').value = p.value || '';
  document.getElementById('payment-due-date').value = p.dueDate || '';
  document.getElementById('payment-status').value = p.status || 'Pendente';
  document.getElementById('payment-notes').value = p.notes || '';

  document.getElementById('modal-payment-title').textContent = 'Editar Fatura';
  openModal('modal-payment');
};

window.markPaymentPaid = async function(id) {
  try {
    await updateDocument('payments', id, {
      status: 'Pago',
      paidAt: new Date().toISOString()
    });
    showToast('Pagamento confirmado!', 'success');
  } catch (e) {
    showToast('Erro ao confirmar pagamento.', 'error');
  }
};

window.deletePaymentConfirm = async function(id, desc) {
  if (confirm(`Deseja excluir a fatura "${desc}"?`)) {
    try {
      await deleteDocument('payments', id);
      showToast('Fatura excluída!', 'info');
    } catch (e) {
      showToast('Erro ao excluir fatura.', 'error');
    }
  }
};

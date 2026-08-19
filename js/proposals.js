import { subscribeToCollection, createDocument, updateDocument, deleteDocument, getCollection } from './firestore.js';
import { formatCurrency, formatDate, escapeHTML, showToast, openModal, closeModal } from './utils.js';

let allProposals = [];
let allClients = [];
let unsubscribe = null;

export function initProposals() {
  cleanupProposals();

  subscribeToCollection('clients', (data) => {
    allClients = data;
    populateProposalClientSelect();
  });

  unsubscribe = subscribeToCollection('proposals', (data) => {
    allProposals = data;
    renderProposals();
  });

  initProposalFormHandlers();
}

export function cleanupProposals() {
  if (typeof unsubscribe === 'function') unsubscribe();
}

function populateProposalClientSelect() {
  const select = document.getElementById('proposal-client-id');
  if (!select) return;
  const currentVal = select.value;
  select.innerHTML = '<option value="">Selecione o Cliente / Lead</option>' +
    allClients.map(c => `<option value="${c.id}">${escapeHTML(c.companyName)}</option>`).join('');
  if (currentVal) select.value = currentVal;
}

function renderProposals() {
  const container = document.getElementById('proposals-grid-container');
  if (!container) return;

  const countEl = document.getElementById('proposals-count-text');
  if (countEl) countEl.textContent = `Total: ${allProposals.length} propostas`;

  if (allProposals.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-12 text-center text-outline bg-surface-container rounded-xl border border-outline-variant">
        <span class="material-symbols-outlined text-4xl mb-2 text-outline-variant">request_quote</span>
        <p class="text-base font-medium">Nenhuma proposta comercial criada.</p>
        <button onclick="window.openNewProposalModal()" class="mt-4 px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-medium hover:brightness-110 transition-all">
          Criar Nova Proposta
        </button>
      </div>
    `;
    return;
  }

  const clientMap = new Map(allClients.map(c => [c.id, c.companyName]));

  container.innerHTML = allProposals.map(prop => {
    const clientName = clientMap.get(prop.clientId) || 'Cliente';

    return `
      <div class="bg-surface-container border border-outline-variant rounded-xl p-5 hover:border-outline transition-all flex flex-col justify-between group">
        <div>
          <div class="flex justify-between items-start mb-3">
            <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusClass(prop.status)}">
              ${escapeHTML(prop.status || 'Rascunho')}
            </span>
            <span class="font-mono-md text-sm font-bold text-on-surface">${formatCurrency(prop.value)}</span>
          </div>

          <h3 class="font-headline-sm text-base font-bold text-on-surface group-hover:text-primary transition-colors cursor-pointer" onclick="window.editProposalModal('${prop.id}')">
            ${escapeHTML(prop.title)}
          </h3>
          <p class="text-xs text-outline mt-1 flex items-center gap-1">
            <span class="material-symbols-outlined text-[14px]">corporate_fare</span>
            ${escapeHTML(clientName)}
          </p>

          <p class="text-xs text-on-surface-variant mt-3 line-clamp-2">${escapeHTML(prop.description || prop.scope || 'Sem escopo detalhado')}</p>

          <div class="mt-4 pt-3 border-t border-outline-variant/30 text-xs text-outline space-y-1">
            <div class="flex justify-between">
              <span>Prazo: <strong>${escapeHTML(prop.deadline || '20 dias')}</strong></span>
              <span>Entrada: <strong>${formatCurrency(prop.downPayment || (prop.value / 2))}</strong></span>
            </div>
            ${prop.validUntil ? `<div>Válida até: ${formatDate(prop.validUntil)}</div>` : ''}
          </div>
        </div>

        <div class="mt-4 pt-3 border-t border-outline-variant/30 flex justify-between items-center">
          <button onclick="window.printProposal('${prop.id}')" class="px-3 py-1.5 bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant rounded-lg text-xs text-on-surface font-medium transition-colors flex items-center gap-1.5">
            <span class="material-symbols-outlined text-[15px]">print</span> PDF / Proposta
          </button>
          <div class="flex items-center gap-1">
            <button onclick="window.editProposalModal('${prop.id}')" class="p-1 text-outline hover:text-on-surface rounded hover:bg-surface-container-high" title="Editar">
              <span class="material-symbols-outlined text-[18px]">edit</span>
            </button>
            <button onclick="window.deleteProposalConfirm('${prop.id}', '${escapeHTML(prop.title)}')" class="p-1 text-outline hover:text-rose-400 rounded hover:bg-surface-container-high" title="Excluir">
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
    case 'Aceita': return 'bg-secondary/15 text-secondary border-secondary/30';
    case 'Enviada': return 'bg-primary/10 text-primary border-primary/20';
    case 'Negociação': return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
    case 'Recusada': return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
    default: return 'bg-surface-container-high text-outline border-outline-variant';
  }
}

function initProposalFormHandlers() {
  const form = document.getElementById('form-proposal');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById('proposal-form-id').value;
      const data = {
        title: document.getElementById('proposal-title').value.trim(),
        clientId: document.getElementById('proposal-client-id').value,
        value: Number(document.getElementById('proposal-value').value) || 0,
        downPayment: Number(document.getElementById('proposal-downpayment').value) || 0,
        deadline: document.getElementById('proposal-deadline').value.trim(),
        changesIncluded: document.getElementById('proposal-changes').value.trim(),
        hosting: document.getElementById('proposal-hosting').value.trim(),
        domain: document.getElementById('proposal-domain').value.trim(),
        maintenance: document.getElementById('proposal-maintenance').value.trim(),
        validUntil: document.getElementById('proposal-valid-until').value,
        status: document.getElementById('proposal-status').value,
        scope: document.getElementById('proposal-scope').value.trim(),
        description: document.getElementById('proposal-desc').value.trim()
      };

      try {
        if (id) {
          await updateDocument('proposals', id, data);
          showToast('Proposta atualizada!', 'success');
        } else {
          await createDocument('proposals', data);
          showToast('Proposta criada com sucesso!', 'success');
        }
        closeModal('modal-proposal');
      } catch (error) {
        showToast('Erro ao salvar proposta.', 'error');
      }
    };
  }
}

window.openNewProposalModal = function() {
  document.getElementById('form-proposal').reset();
  document.getElementById('proposal-form-id').value = '';
  document.getElementById('modal-proposal-title').textContent = 'Nova Proposta Comercial';
  document.getElementById('proposal-status').value = 'Rascunho';
  document.getElementById('proposal-deadline').value = '20 a 30 dias úteis';
  document.getElementById('proposal-changes').value = '3 rodadas de revisão';
  openModal('modal-proposal');
};

window.editProposalModal = function(id) {
  const prop = allProposals.find(p => p.id === id);
  if (!prop) return;

  document.getElementById('proposal-form-id').value = prop.id;
  document.getElementById('proposal-title').value = prop.title || '';
  document.getElementById('proposal-client-id').value = prop.clientId || '';
  document.getElementById('proposal-value').value = prop.value || '';
  document.getElementById('proposal-downpayment').value = prop.downPayment || '';
  document.getElementById('proposal-deadline').value = prop.deadline || '';
  document.getElementById('proposal-changes').value = prop.changesIncluded || '';
  document.getElementById('proposal-hosting').value = prop.hosting || '';
  document.getElementById('proposal-domain').value = prop.domain || '';
  document.getElementById('proposal-maintenance').value = prop.maintenance || '';
  document.getElementById('proposal-valid-until').value = prop.validUntil || '';
  document.getElementById('proposal-status').value = prop.status || 'Rascunho';
  document.getElementById('proposal-scope').value = prop.scope || '';
  document.getElementById('proposal-desc').value = prop.description || '';

  document.getElementById('modal-proposal-title').textContent = 'Editar Proposta';
  openModal('modal-proposal');
};

window.deleteProposalConfirm = async function(id, title) {
  if (confirm(`Deseja excluir a proposta "${title}"?`)) {
    try {
      await deleteDocument('proposals', id);
      showToast('Proposta excluída!', 'info');
    } catch (e) {
      showToast('Erro ao excluir proposta.', 'error');
    }
  }
};

window.printProposal = function(id) {
  const prop = allProposals.find(p => p.id === id);
  if (!prop) return;

  const client = allClients.find(c => c.id === prop.clientId) || { companyName: 'Cliente' };

  const content = `
PROPOSTA COMERCIAL DE DESENVOLVIMENTO WEB
=========================================

CLIENTE: ${client.companyName}
DATA DE EMISSÃO: ${new Date().toLocaleDateString('pt-BR')}
VALIDADE DA PROPOSTA: ${formatDate(prop.validUntil) || '15 dias'}

TÍTULO DO PROJETO:
${prop.title}

1. ESCOPO DOS SERVIÇOS
----------------------
${prop.scope || prop.description || 'Desenvolvimento completo conforme especificações alinhadas.'}

2. PRAZOS E RODADAS DE REVISÃO
------------------------------
Prazo de entrega estimado: ${prop.deadline || '20 a 30 dias úteis'}
Alterações e revisões inclusas: ${prop.changesIncluded || '3 rodadas de ajustes finos'}

3. INVESTIMENTO E FORMAS DE PAGAMENTO
-------------------------------------
Valor Total do Projeto: ${formatCurrency(prop.value)}
Entrada (Sinal): ${formatCurrency(prop.downPayment || (prop.value / 2))}
Saldo restante: ${formatCurrency(prop.value - (prop.downPayment || (prop.value / 2)))} na entrega final.

4. INFRAESTRUTURA E MANUTENÇÃO RECORRENTE
-----------------------------------------
Domínio: ${prop.domain || 'Incluso / Configurado pelo cliente'}
Hospedagem: ${prop.hosting || 'Servidor Cloud de Alta Performance'}
Manutenção Mensal: ${prop.maintenance || 'Plano de suporte e atualizações disponível'}

Agradecemos a oportunidade de apresentar esta proposta.
LancerPro Studio
`;

  const printWindow = document.getElementById('printable-contract-view');
  const printContent = document.getElementById('printable-contract-content');

  if (printWindow && printContent) {
    printContent.innerText = content;
    printWindow.classList.remove('hidden');
    document.body.classList.add('printing-mode');

    setTimeout(() => {
      window.print();
    }, 200);
  }
};

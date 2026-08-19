import { subscribeToCollection, createDocument, updateDocument, deleteDocument, getCollection, getDocument } from './firestore.js';
import { formatCurrency, formatDate, escapeHTML, showToast, openModal, closeModal } from './utils.js';
import { auth } from './firebase-config.js';

let allContracts = [];
let allTemplates = [];
let allClients = [];
let allProjects = [];
let unsubscribe = null;

export function initContracts() {
  cleanupContracts();

  subscribeToCollection('clients', (data) => {
    allClients = data;
    populateContractClientSelect();
  });

  subscribeToCollection('projects', (data) => {
    allProjects = data;
  });

  subscribeToCollection('contractTemplates', (data) => {
    allTemplates = data;
    populateContractTemplateSelect();
  });

  unsubscribe = subscribeToCollection('contracts', (data) => {
    allContracts = data;
    renderContractsList();
  });

  initContractFormHandlers();
}

export function cleanupContracts() {
  if (typeof unsubscribe === 'function') unsubscribe();
}

function populateContractClientSelect() {
  const select = document.getElementById('contract-client-id');
  if (!select) return;
  const currentVal = select.value;
  select.innerHTML = '<option value="">Selecione um Cliente</option>' +
    allClients.map(c => `<option value="${c.id}">${escapeHTML(c.companyName)}</option>`).join('');
  if (currentVal) select.value = currentVal;
}

function populateContractTemplateSelect() {
  const select = document.getElementById('contract-template-id');
  if (!select) return;
  const currentVal = select.value;
  select.innerHTML = '<option value="">Usar Modelo Padrão</option>' +
    allTemplates.map(t => `<option value="${t.id}">${escapeHTML(t.title)}</option>`).join('');
  if (currentVal) select.value = currentVal;
}

function renderContractsList() {
  const container = document.getElementById('contracts-grid-container');
  if (!container) return;

  const countEl = document.getElementById('contracts-count-text');
  if (countEl) countEl.textContent = `Total: ${allContracts.length} contratos`;

  if (allContracts.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-12 text-center text-outline bg-surface-container rounded-xl border border-outline-variant">
        <span class="material-symbols-outlined text-4xl mb-2 text-outline-variant">gavel</span>
        <p class="text-base font-medium">Nenhum contrato gerado ainda.</p>
        <button onclick="window.openNewContractModal()" class="mt-4 px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-medium hover:brightness-110 transition-all">
          Gerar Novo Contrato
        </button>
      </div>
    `;
    return;
  }

  const clientMap = new Map(allClients.map(c => [c.id, c.companyName]));

  container.innerHTML = allContracts.map(c => {
    const clientName = clientMap.get(c.clientId) || 'Cliente Geral';

    return `
      <div class="bg-surface-container border border-outline-variant rounded-xl p-5 hover:border-outline transition-all flex flex-col justify-between group">
        <div>
          <div class="flex justify-between items-start mb-3">
            <span class="px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusClass(c.status)}">
              ${escapeHTML(c.status || 'Rascunho')}
            </span>
            <span class="font-mono-md text-sm font-bold text-on-surface">${formatCurrency(c.value)}</span>
          </div>

          <h3 class="font-headline-sm text-base font-bold text-on-surface group-hover:text-primary transition-colors cursor-pointer" onclick="window.editContractModal('${c.id}')">
            ${escapeHTML(c.title)}
          </h3>
          <p class="text-xs text-outline mt-1 flex items-center gap-1">
            <span class="material-symbols-outlined text-[14px]">corporate_fare</span>
            ${escapeHTML(clientName)}
          </p>

          <div class="mt-4 pt-3 border-t border-outline-variant/30 text-xs text-outline flex justify-between">
            <span>Criado em: ${formatDate(c.createdAt)}</span>
            ${c.signedAt ? `<span class="text-secondary font-medium">Assinado em ${formatDate(c.signedAt)}</span>` : '<span class="text-amber-400">Pendente</span>'}
          </div>
        </div>

        <div class="mt-4 pt-3 border-t border-outline-variant/30 flex justify-between items-center">
          <button onclick="window.printContract('${c.id}')" class="px-3 py-1.5 bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant rounded-lg text-xs text-on-surface font-medium transition-colors flex items-center gap-1.5">
            <span class="material-symbols-outlined text-[15px]">print</span> Visualizar / Imprimir
          </button>
          <div class="flex items-center gap-1">
            <button onclick="window.editContractModal('${c.id}')" class="p-1 text-outline hover:text-on-surface rounded hover:bg-surface-container-high" title="Editar">
              <span class="material-symbols-outlined text-[18px]">edit</span>
            </button>
            <button onclick="window.deleteContractConfirm('${c.id}', '${escapeHTML(c.title)}')" class="p-1 text-outline hover:text-rose-400 rounded hover:bg-surface-container-high" title="Excluir">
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
    case 'Assinado': return 'bg-secondary/10 text-secondary border-secondary/20';
    case 'Enviado': return 'bg-primary/10 text-primary border-primary/20';
    case 'Em Análise': return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
    default: return 'bg-surface-container-high text-outline border-outline-variant';
  }
}

// Dynamic Template Variable Replacer
export async function generateContractText(templateContent, clientData = {}, projectData = {}, customValues = {}) {
  const user = auth.currentUser;
  let devSettings = {};
  if (user) {
    const settingsDoc = await getDocument('settings', user.uid);
    if (settingsDoc) devSettings = settingsDoc;
  }

  const valorTotal = customValues.value || projectData.value || devSettings.defaultSiteValue || 0;
  const downPayment = customValues.downPayment || (valorTotal / 2);
  const saldoRestante = Math.max(0, valorTotal - downPayment);

  const variables = {
    '{{cliente_nome}}': clientData.responsibleName || clientData.companyName || 'Contratante',
    '{{empresa}}': clientData.companyName || 'Empresa Contratante',
    '{{cpf_cnpj}}': clientData.document || '00.000.000/0000-00',
    '{{endereco}}': clientData.address || 'Endereço da Contratante',
    '{{telefone}}': clientData.whatsapp || clientData.phone || '(00) 00000-0000',
    '{{email}}': clientData.email || 'contato@cliente.com',
    '{{projeto}}': projectData.title || customValues.projectTitle || 'Desenvolvimento de Website / Sistema',
    '{{valor}}': formatCurrency(valorTotal),
    '{{entrada}}': formatCurrency(downPayment),
    '{{saldo}}': formatCurrency(saldoRestante),
    '{{prazo}}': customValues.deadline || projectData.deadline || devSettings.defaultDeadline || '20 a 30 dias úteis',
    '{{cidade}}': devSettings.city || 'São Paulo - SP',
    '{{data}}': new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }),
    '{{minha_empresa}}': devSettings.brandName || 'LancerPro Studio',
    '{{meu_nome}}': devSettings.developerName || user?.displayName || 'Desenvolvedor Responsável',
    '{{meu_documento}}': devSettings.document || 'CNPJ / CPF do Desenvolvedor',
    '{{minha_cidade}}': devSettings.city || 'São Paulo - SP',
    '{{valor_manutencao}}': formatCurrency(devSettings.defaultMaintenanceValue || 450)
  };

  let rendered = templateContent || '';
  Object.entries(variables).forEach(([key, val]) => {
    rendered = rendered.replaceAll(key, val);
  });

  return rendered;
}

function initContractFormHandlers() {
  const form = document.getElementById('form-contract');
  const clientSelect = document.getElementById('contract-client-id');
  const templateSelect = document.getElementById('contract-template-id');
  const contentArea = document.getElementById('contract-content');

  // Trigger dynamic auto-fill when client or template is selected
  async function triggerAutoFill() {
    const clientId = clientSelect.value;
    const templateId = templateSelect.value;
    const client = allClients.find(c => c.id === clientId) || {};
    const template = allTemplates.find(t => t.id === templateId) || allTemplates.find(t => t.isDefault) || { content: '' };
    const val = Number(document.getElementById('contract-value').value) || 0;
    const down = Number(document.getElementById('contract-downpayment').value) || (val / 2);

    if (template.content) {
      const replaced = await generateContractText(template.content, client, {}, { value: val, downPayment: down });
      contentArea.value = replaced;
    }
  }

  if (clientSelect) clientSelect.onchange = triggerAutoFill;
  if (templateSelect) templateSelect.onchange = triggerAutoFill;

  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById('contract-form-id').value;
      const data = {
        title: document.getElementById('contract-title').value.trim(),
        clientId: document.getElementById('contract-client-id').value,
        templateId: document.getElementById('contract-template-id').value,
        value: Number(document.getElementById('contract-value').value) || 0,
        downPayment: Number(document.getElementById('contract-downpayment').value) || 0,
        status: document.getElementById('contract-status').value,
        content: contentArea.value.trim()
      };

      try {
        if (id) {
          await updateDocument('contracts', id, data);
          showToast('Contrato atualizado!', 'success');
        } else {
          await createDocument('contracts', data);
          showToast('Contrato criado!', 'success');
        }
        closeModal('modal-contract');
      } catch (error) {
        showToast('Erro ao salvar contrato.', 'error');
      }
    };
  }
}

window.openNewContractModal = async function() {
  document.getElementById('form-contract').reset();
  document.getElementById('contract-form-id').value = '';
  document.getElementById('modal-contract-title').textContent = 'Novo Contrato';
  document.getElementById('contract-status').value = 'Rascunho';

  // Load default template content
  const defaultTemplate = allTemplates.find(t => t.isDefault) || allTemplates[0];
  if (defaultTemplate) {
    document.getElementById('contract-content').value = defaultTemplate.content;
  }
  openModal('modal-contract');
};

window.openNewContractForClient = async function(clientId) {
  await window.openNewContractModal();
  document.getElementById('contract-client-id').value = clientId;
  const client = allClients.find(c => c.id === clientId);
  if (client) {
    document.getElementById('contract-title').value = `Contrato de Prestação de Serviços - ${client.companyName}`;
    const defaultTemplate = allTemplates.find(t => t.isDefault) || allTemplates[0];
    if (defaultTemplate) {
      document.getElementById('contract-content').value = await generateContractText(defaultTemplate.content, client);
    }
  }
};

window.editContractModal = function(id) {
  const c = allContracts.find(item => item.id === id);
  if (!c) return;

  document.getElementById('contract-form-id').value = c.id;
  document.getElementById('contract-title').value = c.title || '';
  document.getElementById('contract-client-id').value = c.clientId || '';
  document.getElementById('contract-template-id').value = c.templateId || '';
  document.getElementById('contract-value').value = c.value || '';
  document.getElementById('contract-downpayment').value = c.downPayment || '';
  document.getElementById('contract-status').value = c.status || 'Rascunho';
  document.getElementById('contract-content').value = c.content || '';

  document.getElementById('modal-contract-title').textContent = 'Editar Contrato';
  openModal('modal-contract');
};

window.deleteContractConfirm = async function(id, title) {
  if (confirm(`Deseja excluir o contrato "${title}"?`)) {
    try {
      await deleteDocument('contracts', id);
      showToast('Contrato excluído!', 'info');
    } catch (e) {
      showToast('Erro ao excluir contrato.', 'error');
    }
  }
};

// Print / PDF Preview Screen
window.printContract = function(id) {
  const c = allContracts.find(item => item.id === id);
  if (!c) return;

  const printWindow = document.getElementById('printable-contract-view');
  const printContent = document.getElementById('printable-contract-content');

  if (printWindow && printContent) {
    printContent.innerText = c.content;
    printWindow.classList.remove('hidden');
    document.body.classList.add('printing-mode');

    // Trigger browser print
    setTimeout(() => {
      window.print();
    }, 200);
  }
};

window.closePrintView = function() {
  const printWindow = document.getElementById('printable-contract-view');
  if (printWindow) {
    printWindow.classList.add('hidden');
    document.body.classList.remove('printing-mode');
  }
};

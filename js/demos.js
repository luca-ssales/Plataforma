import { subscribeToCollection, createDocument, updateDocument, deleteDocument } from './firestore.js';
import { formatDate, escapeHTML, showToast, openModal, closeModal } from './utils.js';

let allDemos = [];
let allLeads = [];
let unsubscribe = null;

export function initDemos() {
  cleanupDemos();

  subscribeToCollection('leads', (data) => {
    allLeads = data;
    populateDemoLeadSelect();
  });

  unsubscribe = subscribeToCollection('demos', (data) => {
    allDemos = data;
    renderDemos();
  });

  initDemoFormHandlers();
}

export function cleanupDemos() {
  if (typeof unsubscribe === 'function') unsubscribe();
}

function populateDemoLeadSelect() {
  const select = document.getElementById('demo-lead-id');
  if (!select) return;
  const currentVal = select.value;
  select.innerHTML = '<option value="">Selecione o Lead / Prospect</option>' +
    allLeads.map(l => `<option value="${l.id}">${escapeHTML(l.companyName)} (${escapeHTML(l.niche || 'Geral')})</option>`).join('');
  if (currentVal) select.value = currentVal;
}

function renderDemos() {
  const container = document.getElementById('demos-grid-container');
  if (!container) return;

  const countEl = document.getElementById('demos-count-text');
  if (countEl) countEl.textContent = `Total: ${allDemos.length} demos criadas`;

  if (allDemos.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-12 text-center text-outline bg-surface-container rounded-xl border border-outline-variant">
        <span class="material-symbols-outlined text-4xl mb-2 text-outline-variant">web</span>
        <p class="text-base font-medium">Nenhuma demo personalizada cadastrada.</p>
        <button onclick="window.openNewDemoModal()" class="mt-4 px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-medium hover:brightness-110 transition-all">
          Criar Nova Demo
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = allDemos.map(demo => `
    <div class="bg-surface-container border border-outline-variant rounded-xl p-5 hover:border-outline transition-all flex flex-col justify-between group">
      <div>
        <div class="flex justify-between items-start mb-3">
          <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getDemoStatusClass(demo.status)}">
            ${escapeHTML(demo.status || 'Em criação')}
          </span>
          <span class="text-xs text-outline font-medium">${escapeHTML(demo.niche || 'Website')}</span>
        </div>

        <h3 class="font-headline-sm text-base font-bold text-on-surface group-hover:text-primary transition-colors cursor-pointer" onclick="window.editDemoModal('${demo.id}')">
          ${escapeHTML(demo.companyName)}
        </h3>

        ${demo.instagram ? `
          <div class="text-xs text-outline mt-1 flex items-center gap-1">
            <span class="material-symbols-outlined text-[14px]">photo_camera</span>
            <span>${escapeHTML(demo.instagram)}</span>
          </div>
        ` : ''}

        <div class="mt-4 pt-3 border-t border-outline-variant/30 space-y-2">
          ${demo.demoUrl ? `
            <a href="${demo.demoUrl}" target="_blank" class="flex items-center justify-between p-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant/50 text-xs text-primary font-medium transition-colors">
              <span class="truncate">Ver Demo Online</span>
              <span class="material-symbols-outlined text-[16px]">open_in_new</span>
            </a>
          ` : '<span class="text-xs text-outline italic">URL da demo não definida</span>'}
        </div>
      </div>

      <div class="mt-4 pt-3 border-t border-outline-variant/30 flex justify-between items-center text-xs">
        <span class="text-outline">${formatDate(demo.createdAt)}</span>
        <div class="flex items-center gap-1">
          ${demo.repositoryUrl ? `
            <a href="${demo.repositoryUrl}" target="_blank" class="p-1 text-outline hover:text-on-surface rounded hover:bg-surface-container-high" title="Código">
              <span class="material-symbols-outlined text-[18px]">code</span>
            </a>
          ` : ''}
          <button onclick="window.editDemoModal('${demo.id}')" class="p-1 text-outline hover:text-on-surface rounded hover:bg-surface-container-high" title="Editar">
            <span class="material-symbols-outlined text-[18px]">edit</span>
          </button>
          <button onclick="window.deleteDemoConfirm('${demo.id}', '${escapeHTML(demo.companyName)}')" class="p-1 text-outline hover:text-rose-400 rounded hover:bg-surface-container-high" title="Excluir">
            <span class="material-symbols-outlined text-[18px]">delete</span>
          </button>
        </div>
      </div>
    </div>
  `).join('');
}

function getDemoStatusClass(status) {
  switch (status) {
    case 'Convertida': return 'bg-secondary/15 text-secondary border-secondary/30';
    case 'Pronta': return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
    case 'Enviada': return 'bg-primary/10 text-primary border-primary/20';
    case 'Visualizada': return 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20';
    case 'Interessado': return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
    default: return 'bg-surface-container-high text-outline border-outline-variant';
  }
}

function initDemoFormHandlers() {
  const form = document.getElementById('form-demo');
  const leadSelect = document.getElementById('demo-lead-id');

  if (leadSelect) {
    leadSelect.onchange = () => {
      const leadId = leadSelect.value;
      const lead = allLeads.find(l => l.id === leadId);
      if (lead) {
        document.getElementById('demo-company').value = lead.companyName || '';
        document.getElementById('demo-niche').value = lead.niche || '';
        document.getElementById('demo-instagram').value = lead.instagram || '';
      }
    };
  }

  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById('demo-form-id').value;
      const data = {
        companyName: document.getElementById('demo-company').value.trim(),
        leadId: document.getElementById('demo-lead-id').value,
        niche: document.getElementById('demo-niche').value.trim(),
        instagram: document.getElementById('demo-instagram').value.trim(),
        demoUrl: document.getElementById('demo-url').value.trim(),
        repositoryUrl: document.getElementById('demo-repo').value.trim(),
        status: document.getElementById('demo-status').value
      };

      try {
        if (id) {
          await updateDocument('demos', id, data);
          showToast('Demo atualizada!', 'success');
        } else {
          await createDocument('demos', data);
          showToast('Demo cadastrada!', 'success');
        }
        closeModal('modal-demo');
      } catch (error) {
        showToast('Erro ao salvar demo.', 'error');
      }
    };
  }
}

window.openNewDemoModal = function() {
  document.getElementById('form-demo').reset();
  document.getElementById('demo-form-id').value = '';
  document.getElementById('modal-demo-title').textContent = 'Nova Demo';
  document.getElementById('demo-status').value = 'Pronta';
  openModal('modal-demo');
};

window.editDemoModal = function(id) {
  const demo = allDemos.find(d => d.id === id);
  if (!demo) return;

  document.getElementById('demo-form-id').value = demo.id;
  document.getElementById('demo-lead-id').value = demo.leadId || '';
  document.getElementById('demo-company').value = demo.companyName || '';
  document.getElementById('demo-niche').value = demo.niche || '';
  document.getElementById('demo-instagram').value = demo.instagram || '';
  document.getElementById('demo-url').value = demo.demoUrl || '';
  document.getElementById('demo-repo').value = demo.repositoryUrl || '';
  document.getElementById('demo-status').value = demo.status || 'Pronta';

  document.getElementById('modal-demo-title').textContent = 'Editar Demo';
  openModal('modal-demo');
};

window.deleteDemoConfirm = async function(id, name) {
  if (confirm(`Deseja excluir a demo de "${name}"?`)) {
    try {
      await deleteDocument('demos', id);
      showToast('Demo excluída!', 'info');
    } catch (e) {
      showToast('Erro ao excluir demo.', 'error');
    }
  }
};

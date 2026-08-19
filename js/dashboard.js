import { subscribeToCollection, updateDocument } from './firestore.js';
import { formatCurrency, timeAgo, showToast, escapeHTML } from './utils.js';

let unsubscribers = [];

export function initDashboard() {
  cleanupDashboard();

  let leadsData = [];
  let clientsData = [];
  let projectsData = [];
  let paymentsData = [];
  let maintenanceData = [];
  let tasksData = [];
  let activitiesData = [];

  function recalculateMetrics() {
    // 1. Leads
    const totalLeads = leadsData.length;
    const leadsEl = document.getElementById('stat-leads-count');
    if (leadsEl) leadsEl.textContent = totalLeads;

    // 2. Clients
    const activeClients = clientsData.filter(c => c.status !== 'Inativo').length;
    const clientsEl = document.getElementById('stat-clients-count');
    if (clientsEl) clientsEl.textContent = activeClients;

    // 3. Active Projects
    const ongoingProjects = projectsData.filter(p => p.status !== 'Publicado' && p.status !== 'Aprovado').length;
    const projectsEl = document.getElementById('stat-projects-count');
    if (projectsEl) projectsEl.textContent = ongoingProjects;

    // 4. Monthly Revenue (paid in current month)
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    let monthlyRevenue = 0;
    let totalRevenue = 0;
    let pendingRevenue = 0;

    paymentsData.forEach(p => {
      const val = Number(p.value) || 0;
      if (p.status === 'Pago') {
        totalRevenue += val;
        if (p.paidAt) {
          const paidDate = new Date(p.paidAt);
          if (paidDate.getMonth() === currentMonth && paidDate.getFullYear() === currentYear) {
            monthlyRevenue += val;
          }
        } else {
          monthlyRevenue += val; // fallback if paidAt not set
        }
      } else if (p.status === 'Pendente' || p.status === 'Atrasado') {
        pendingRevenue += val;
      }
    });

    const monthlyEl = document.getElementById('stat-monthly-revenue');
    if (monthlyEl) monthlyEl.textContent = formatCurrency(monthlyRevenue);

    const totalRevEl = document.getElementById('stat-total-revenue');
    if (totalRevEl) totalRevEl.textContent = formatCurrency(totalRevenue);

    // 5. MRR Maintenance
    const mrr = maintenanceData
      .filter(m => m.status === 'Ativo')
      .reduce((sum, m) => sum + (Number(m.monthlyValue) || 0), 0);
    const mrrEl = document.getElementById('stat-mrr');
    if (mrrEl) mrrEl.textContent = formatCurrency(mrr);

    // Render Recent Activities
    renderRecentActivities(activitiesData, leadsData, paymentsData, projectsData);

    // Render Pending Tasks
    renderPendingTasks(tasksData);
  }

  // Subscribe to collections for real-time dashboard updates
  unsubscribers.push(subscribeToCollection('leads', (data) => {
    leadsData = data;
    recalculateMetrics();
  }));

  unsubscribers.push(subscribeToCollection('clients', (data) => {
    clientsData = data;
    recalculateMetrics();
  }));

  unsubscribers.push(subscribeToCollection('projects', (data) => {
    projectsData = data;
    recalculateMetrics();
  }));

  unsubscribers.push(subscribeToCollection('payments', (data) => {
    paymentsData = data;
    recalculateMetrics();
  }));

  unsubscribers.push(subscribeToCollection('maintenancePlans', (data) => {
    maintenanceData = data;
    recalculateMetrics();
  }));

  unsubscribers.push(subscribeToCollection('tasks', (data) => {
    tasksData = data;
    recalculateMetrics();
  }));

  unsubscribers.push(subscribeToCollection('activityLogs', (data) => {
    activitiesData = data.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    recalculateMetrics();
  }));
}

export function cleanupDashboard() {
  unsubscribers.forEach(unsub => typeof unsub === 'function' && unsub());
  unsubscribers = [];
}

function renderRecentActivities(activities, leads, payments, projects) {
  const container = document.getElementById('dashboard-recent-activities');
  if (!container) return;

  if (activities.length === 0) {
    // Render derived recent events from other collections if activityLogs is still empty
    const combined = [
      ...leads.slice(0, 3).map(l => ({
        title: 'Novo lead cadastrado',
        description: `${l.companyName} (${l.niche || 'Geral'})`,
        type: 'leads',
        createdAt: l.createdAt
      })),
      ...payments.filter(p => p.status === 'Pago').slice(0, 3).map(p => ({
        title: 'Pagamento recebido',
        description: `${p.description} - ${formatCurrency(p.value)}`,
        type: 'payments',
        createdAt: p.paidAt || p.updatedAt || p.createdAt
      })),
      ...projects.slice(0, 3).map(pr => ({
        title: 'Projeto atualizado',
        description: `${pr.title} (Status: ${pr.status})`,
        type: 'projects',
        createdAt: pr.updatedAt || pr.createdAt
      }))
    ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);

    if (combined.length === 0) {
      container.innerHTML = `
        <div class="py-8 text-center text-outline">
          <span class="material-symbols-outlined text-3xl mb-1 text-outline-variant">history</span>
          <p class="text-sm">Nenhuma atividade registrada ainda.</p>
        </div>
      `;
      return;
    }
    activities = combined;
  }

  const colorMap = {
    leads: 'bg-primary ring-primary/20',
    clients: 'bg-secondary ring-secondary/20',
    payments: 'bg-secondary ring-secondary/20',
    projects: 'bg-tertiary ring-tertiary/20',
    contracts: 'bg-indigo-400 ring-indigo-400/20',
    tasks: 'bg-amber-400 ring-amber-400/20',
    delete: 'bg-rose-400 ring-rose-400/20',
    general: 'bg-outline ring-outline/20'
  };

  container.innerHTML = activities.slice(0, 6).map(act => {
    const dotColor = colorMap[act.type] || colorMap.general;
    return `
      <div class="relative pl-6 py-3 border-b border-outline-variant/30 last:border-0 group hover:bg-surface-container-high/30 transition-colors rounded-lg px-2">
        <div class="absolute left-2 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full ${dotColor} ring-4"></div>
        <div class="flex justify-between items-center ml-2">
          <div>
            <p class="font-body-md text-body-md text-on-surface font-medium">${escapeHTML(act.title)}</p>
            <p class="font-body-sm text-body-sm text-outline">${escapeHTML(act.description || '')}</p>
          </div>
          <span class="font-mono-md text-mono-md text-outline-variant text-xs shrink-0 ml-3">${timeAgo(act.createdAt)}</span>
        </div>
      </div>
    `;
  }).join('');
}

function renderPendingTasks(tasks) {
  const container = document.getElementById('dashboard-pending-tasks');
  if (!container) return;

  if (tasks.length === 0) {
    container.innerHTML = `
      <div class="py-8 text-center text-outline">
        <span class="material-symbols-outlined text-3xl mb-1 text-outline-variant">task_alt</span>
        <p class="text-sm">Nenhuma tarefa pendente!</p>
        <button onclick="window.appNav('tasks')" class="text-xs text-primary hover:underline mt-2 inline-block">Criar nova tarefa</button>
      </div>
    `;
    return;
  }

  // Sort: pending first, then by priority
  const priorityWeight = { 'Urgente': 4, 'Alta': 3, 'Normal': 2, 'Baixa': 1 };
  const sortedTasks = [...tasks].sort((a, b) => {
    if (a.status === 'Concluída' && b.status !== 'Concluída') return 1;
    if (a.status !== 'Concluída' && b.status === 'Concluída') return -1;
    return (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
  }).slice(0, 5);

  container.innerHTML = sortedTasks.map(t => {
    const isDone = t.status === 'Concluída';
    const priorityClass = t.priority === 'Urgente' || t.priority === 'Alta' 
      ? 'text-rose-400 bg-rose-500/10 border-rose-500/20'
      : t.priority === 'Normal'
      ? 'text-amber-400 bg-amber-500/10 border-amber-500/20'
      : 'text-outline bg-surface-container-highest border-outline-variant';

    return `
      <div class="flex items-start space-x-3 p-3 rounded-lg bg-surface-container-low border border-outline-variant/30 hover:border-outline-variant transition-colors cursor-pointer ${isDone ? 'opacity-50' : ''}" onclick="window.toggleTaskStatus('${t.id}', '${t.status}')">
        <div class="mt-0.5 w-4 h-4 rounded border border-outline flex items-center justify-center ${isDone ? 'bg-primary border-primary text-on-primary' : 'hover:border-primary'}">
          ${isDone ? '<span class="material-symbols-outlined text-[12px]">check</span>' : ''}
        </div>
        <div class="flex-1 min-w-0">
          <p class="font-body-sm text-body-sm text-on-surface font-medium leading-tight mb-1 truncate ${isDone ? 'line-through text-outline' : ''}">${escapeHTML(t.title)}</p>
          <div class="flex items-center gap-2">
            <span class="inline-block px-1.5 py-0.5 rounded text-[10px] font-medium border ${priorityClass}">${escapeHTML(t.priority || 'Normal')}</span>
            ${t.dueDate ? `<span class="text-[11px] text-outline flex items-center gap-1"><span class="material-symbols-outlined text-[12px]">calendar_today</span> ${t.dueDate}</span>` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// Global helper for toggling task from dashboard
window.toggleTaskStatus = async function(taskId, currentStatus) {
  try {
    const nextStatus = currentStatus === 'Concluída' ? 'Pendente' : 'Concluída';
    await updateDocument('tasks', taskId, { status: nextStatus });
    showToast(nextStatus === 'Concluída' ? 'Tarefa concluída!' : 'Tarefa reaberta.', 'info');
  } catch (error) {
    showToast('Erro ao atualizar tarefa.', 'error');
  }
};

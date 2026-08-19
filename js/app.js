import { initAuth, getCurrentUser, loginUser, registerUser, resetPassword, logoutUser, onAuthChanged } from './auth.js';
import { initModalListeners, showToast, openModal, closeModal } from './utils.js';
import { initDashboard } from './dashboard.js';
import { initLeads } from './leads.js';
import { initClients, closeClientDetail } from './clients.js';
import { initProjects } from './projects.js';
import { initContracts } from './contracts.js';
import { initProposals } from './proposals.js';
import { initFinance } from './finance.js';
import { initDemos } from './demos.js';
import { initMaintenance } from './maintenance.js';
import { initDomains } from './domains.js';
import { initTasks } from './tasks.js';
import { initSettings } from './settings.js';
import { getCollection } from './firestore.js';

let currentRoute = 'dashboard';

export function navigateTo(route) {
  currentRoute = route;

  // Hide all view panels
  const views = document.querySelectorAll('.view-panel');
  views.forEach(v => v.classList.add('hidden'));

  // Show target view
  const target = document.getElementById(`view-${route}`);
  if (target) {
    target.classList.remove('hidden');
  }

  // Update navigation link states
  const navLinks = document.querySelectorAll('.sidebar-nav-item');
  navLinks.forEach(link => {
    const navRoute = link.getAttribute('data-route');
    if (navRoute === route) {
      link.className = 'sidebar-nav-item flex items-center gap-3 px-3 py-2 rounded-lg text-primary font-medium bg-primary/10 border border-primary/20 transition-colors';
    } else {
      link.className = 'sidebar-nav-item flex items-center gap-3 px-3 py-2 rounded-lg text-outline hover:text-on-surface hover:bg-surface-container-highest transition-colors font-normal';
    }
  });

  // Mobile sidebar close
  const sidebar = document.getElementById('main-sidebar');
  if (sidebar && window.innerWidth < 1024) {
    sidebar.classList.add('-translate-x-full');
  }

  // If leaving clients view, reset client detail
  if (route !== 'clients') {
    closeClientDetail();
  }

  // Module lifecycle init
  switch (route) {
    case 'dashboard':
      initDashboard();
      break;
    case 'leads':
      initLeads();
      break;
    case 'clients':
      initClients();
      break;
    case 'projects':
      initProjects();
      break;
    case 'contracts':
      initContracts();
      break;
    case 'proposals':
      initProposals();
      break;
    case 'finance':
      initFinance();
      break;
    case 'demos':
      initDemos();
      break;
    case 'maintenance':
      initMaintenance();
      break;
    case 'domains':
      initDomains();
      break;
    case 'tasks':
      initTasks();
      break;
    case 'settings':
      initSettings();
      break;
  }
}

window.appNav = navigateTo;

// Global App Initialization
document.addEventListener('DOMContentLoaded', () => {
  initModalListeners();
  initAuthUI();
  initGlobalSearch();
  initAuth();

  onAuthChanged((user) => {
    if (user) {
      navigateTo(currentRoute);
    }
  });

  // Sidebar toggle for mobile
  const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
  const sidebar = document.getElementById('main-sidebar');
  if (btnToggleSidebar && sidebar) {
    btnToggleSidebar.onclick = () => {
      sidebar.classList.toggle('-translate-x-full');
    };
  }
});

function initAuthUI() {
  const formLogin = document.getElementById('form-login');
  const formRegister = document.getElementById('form-register');
  const btnShowRegister = document.getElementById('btn-show-register');
  const btnShowLogin = document.getElementById('btn-show-login');
  const btnLogout = document.getElementById('btn-logout');

  if (btnShowRegister) {
    btnShowRegister.onclick = () => {
      document.getElementById('auth-login-box')?.classList.add('hidden');
      document.getElementById('auth-register-box')?.classList.remove('hidden');
    };
  }

  if (btnShowLogin) {
    btnShowLogin.onclick = () => {
      document.getElementById('auth-register-box')?.classList.add('hidden');
      document.getElementById('auth-login-box')?.classList.remove('hidden');
    };
  }

  if (formLogin) {
    formLogin.onsubmit = async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim();
      const pass = document.getElementById('login-password').value;
      const btn = document.getElementById('btn-submit-login');
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="material-symbols-outlined text-sm animate-spin mr-1">refresh</span> Entrando...';
      }
      try {
        await loginUser(email, pass);
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = 'Entrar na Plataforma <span class="material-symbols-outlined text-[16px]">arrow_forward</span>';
        }
      }
    };
  }

  if (formRegister) {
    formRegister.onsubmit = async (e) => {
      e.preventDefault();
      const name = document.getElementById('reg-name').value.trim();
      const email = document.getElementById('reg-email').value.trim();
      const pass = document.getElementById('reg-password').value;
      const btn = document.getElementById('btn-submit-register');
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="material-symbols-outlined text-sm animate-spin mr-1">refresh</span> Criando conta...';
      }
      try {
        await registerUser(email, pass, name);
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = 'Criar Conta de Desenvolvedor <span class="material-symbols-outlined text-[16px]">arrow_forward</span>';
        }
      }
    };
  }

  if (btnLogout) {
    btnLogout.onclick = () => {
      logoutUser();
    };
  }
}

// Universal Global Search Bar
function initGlobalSearch() {
  const searchInput = document.getElementById('global-search-input');
  const resultsContainer = document.getElementById('global-search-results');

  if (!searchInput || !resultsContainer) return;

  searchInput.oninput = async (e) => {
    const q = e.target.value.toLowerCase().trim();
    if (!q || q.length < 2) {
      resultsContainer.classList.add('hidden');
      return;
    }

    try {
      const [leads, clients, projects, tasks] = await Promise.all([
        getCollection('leads'),
        getCollection('clients'),
        getCollection('projects'),
        getCollection('tasks')
      ]);

      const matchedLeads = leads.filter(l => l.companyName?.toLowerCase().includes(q) || l.niche?.toLowerCase().includes(q));
      const matchedClients = clients.filter(c => c.companyName?.toLowerCase().includes(q) || c.responsibleName?.toLowerCase().includes(q));
      const matchedProjects = projects.filter(p => p.title?.toLowerCase().includes(q));
      const matchedTasks = tasks.filter(t => t.title?.toLowerCase().includes(q));

      const totalMatches = matchedLeads.length + matchedClients.length + matchedProjects.length + matchedTasks.length;

      if (totalMatches === 0) {
        resultsContainer.innerHTML = `<div class="p-4 text-xs text-outline text-center">Nenhum resultado encontrado para "${escapeHTML(q)}"</div>`;
        resultsContainer.classList.remove('hidden');
        return;
      }

      resultsContainer.innerHTML = `
        <div class="p-2 divide-y divide-outline-variant/30 text-xs">
          ${matchedClients.length > 0 ? `
            <div class="py-2">
              <span class="text-[10px] font-bold uppercase text-outline px-2">Clientes (${matchedClients.length})</span>
              ${matchedClients.slice(0, 3).map(c => `
                <div class="px-2 py-1.5 rounded hover:bg-surface-container-high cursor-pointer flex items-center justify-between mt-1" onclick="window.appNav('clients'); window.openClientDetail('${c.id}'); document.getElementById('global-search-results').classList.add('hidden');">
                  <span class="font-medium text-on-surface">${escapeHTML(c.companyName)}</span>
                  <span class="text-[11px] text-primary">Ver cliente</span>
                </div>
              `).join('')}
            </div>
          ` : ''}

          ${matchedLeads.length > 0 ? `
            <div class="py-2">
              <span class="text-[10px] font-bold uppercase text-outline px-2">Leads (${matchedLeads.length})</span>
              ${matchedLeads.slice(0, 3).map(l => `
                <div class="px-2 py-1.5 rounded hover:bg-surface-container-high cursor-pointer flex items-center justify-between mt-1" onclick="window.appNav('leads'); document.getElementById('global-search-results').classList.add('hidden');">
                  <span class="font-medium text-on-surface">${escapeHTML(l.companyName)}</span>
                  <span class="text-[11px] text-outline">${escapeHTML(l.status || 'Novo')}</span>
                </div>
              `).join('')}
            </div>
          ` : ''}

          ${matchedProjects.length > 0 ? `
            <div class="py-2">
              <span class="text-[10px] font-bold uppercase text-outline px-2">Projetos (${matchedProjects.length})</span>
              ${matchedProjects.slice(0, 3).map(p => `
                <div class="px-2 py-1.5 rounded hover:bg-surface-container-high cursor-pointer flex items-center justify-between mt-1" onclick="window.appNav('projects'); document.getElementById('global-search-results').classList.add('hidden');">
                  <span class="font-medium text-on-surface">${escapeHTML(p.title)}</span>
                  <span class="text-[11px] text-outline">${escapeHTML(p.status)}</span>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;
      resultsContainer.classList.remove('hidden');
    } catch (e) {
      console.warn('Search error:', e);
    }
  };

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#global-search-container')) {
      resultsContainer.classList.add('hidden');
    }
  });
}

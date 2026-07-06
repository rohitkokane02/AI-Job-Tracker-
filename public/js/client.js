// API Root Namespace
const API_URL = '/api/v1';

// Global Client-Side State
let state = {
  currentUser: null,
  activeView: 'auth',
  applications: [],
  resumes: [],
  notifications: [],
  dashboardData: null,
  activeAnalysisPolls: {}, // stores interval IDs for running queue jobs
};

// ================= APP INITIALIZATION =================
document.addEventListener('DOMContentLoaded', async () => {
  console.log('CareerHub client initialized.');
  // Check auth state on start
  await checkAuthState();
  
  // Start background notifications polling loop (every 10 seconds)
  setInterval(() => {
    if (state.currentUser) {
      fetchNotifications();
    }
  }, 10000);
});

// ================= GLOBAL LOADER INTERFACES =================
const showLoader = (text = 'Loading workspace...') => {
  document.getElementById('loading-text').innerText = text;
  document.getElementById('global-loading').classList.remove('hidden');
};

const hideLoader = () => {
  document.getElementById('global-loading').classList.add('hidden');
};

// ================= AUTH API & STATE UTILITIES =================
async function checkAuthState() {
  try {
    const res = await fetch(`${API_URL}/auth/me`);
    const data = await res.json();
    
    if (res.ok && data.success) {
      state.currentUser = data.user;
      document.getElementById('user-display-name').innerText = `${data.user.firstName} ${data.user.lastName}`;
      document.getElementById('main-nav').classList.remove('hidden');
      switchView('dashboard');
      fetchNotifications();
    } else {
      showAuthScreen();
    }
  } catch (error) {
    showAuthScreen();
  }
}

function showAuthScreen() {
  state.currentUser = null;
  document.getElementById('main-nav').classList.add('hidden');
  switchView('auth');
}

function toggleAuthTab(tab) {
  const formLogin = document.getElementById('form-login');
  const formRegister = document.getElementById('form-register');
  const btnLogin = document.getElementById('btn-tab-login');
  const btnRegister = document.getElementById('btn-tab-register');

  if (tab === 'login') {
    formLogin.classList.remove('hidden');
    formRegister.classList.add('hidden');
    btnLogin.className = "w-1/2 py-2 rounded-lg text-sm font-semibold text-white bg-gray-900 border border-gray-800 transition";
    btnRegister.className = "w-1/2 py-2 rounded-lg text-sm font-semibold text-gray-400 hover:text-white transition";
  } else {
    formLogin.classList.add('hidden');
    formRegister.classList.remove('hidden');
    btnLogin.className = "w-1/2 py-2 rounded-lg text-sm font-semibold text-gray-400 hover:text-white transition";
    btnRegister.className = "w-1/2 py-2 rounded-lg text-sm font-semibold text-white bg-gray-900 border border-gray-800 transition";
  }
}

async function submitLogin(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;

  showLoader('Signing in...');
  try {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    
    const data = await res.json();
    if (res.ok && data.success) {
      state.currentUser = data.user;
      document.getElementById('user-display-name').innerText = `${data.user.firstName} ${data.user.lastName}`;
      document.getElementById('main-nav').classList.remove('hidden');
      document.getElementById('form-login').reset();
      switchView('dashboard');
      fetchNotifications();
    } else {
      alert(data.error?.message || 'Login failed.');
    }
  } catch (error) {
    alert('Server communication error.');
  } finally {
    hideLoader();
  }
}

async function submitRegister(e) {
  e.preventDefault();
  const firstName = document.getElementById('reg-firstname').value;
  const lastName = document.getElementById('reg-lastname').value;
  const email = document.getElementById('reg-email').value;
  const password = document.getElementById('reg-password').value;

  showLoader('Creating account...');
  try {
    const res = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firstName, lastName, email, password }),
    });
    
    const data = await res.json();
    if (res.ok && data.success) {
      state.currentUser = data.user;
      document.getElementById('user-display-name').innerText = `${data.user.firstName} ${data.user.lastName}`;
      document.getElementById('main-nav').classList.remove('hidden');
      document.getElementById('form-register').reset();
      switchView('dashboard');
      fetchNotifications();
    } else {
      alert(data.error?.message || 'Registration failed.');
    }
  } catch (error) {
    alert('Server communication error.');
  } finally {
    hideLoader();
  }
}

async function handleLogout() {
  if (!confirm('Are you sure you want to log out?')) return;
  
  try {
    await fetch(`${API_URL}/auth/logout`, { method: 'POST' });
    showAuthScreen();
  } catch (error) {
    console.error('Logout failed:', error);
  }
}

// ================= VIEW ROUTING ENGINE =================
function switchView(viewName) {
  state.activeView = viewName;
  
  // Hide all screens
  ['view-auth', 'view-dashboard', 'view-tracker', 'view-resumes'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
    document.getElementById(id).classList.remove('flex');
  });

  // Deactivate all navigation links
  document.querySelectorAll('.nav-link').forEach(el => {
    el.classList.remove('bg-indigo-600/10', 'text-indigo-400');
    el.classList.add('text-gray-300');
  });

  // Activate selected screen
  const targetScreen = document.getElementById(`view-${viewName}`);
  if (viewName === 'auth') {
    targetScreen.classList.remove('hidden');
    targetScreen.classList.add('flex');
  } else {
    targetScreen.classList.remove('hidden');
    targetScreen.classList.add('flex', 'flex-col');
    // Style active link
    const activeLink = document.getElementById(`nav-${viewName}`);
    if (activeLink) {
      activeLink.classList.add('bg-indigo-600/10', 'text-indigo-400');
      activeLink.classList.remove('text-gray-300');
    }
    
    // Load fresh data for the view
    refreshViewData(viewName);
  }
}

async function refreshViewData(viewName) {
  if (viewName === 'dashboard') {
    await fetchDashboardData();
  } else if (viewName === 'tracker') {
    await fetchApplications();
  } else if (viewName === 'resumes') {
    await fetchResumes();
  }
}

// ================= DASHBOARD DATA & RENDERING =================
async function fetchDashboardData() {
  try {
    const res = await fetch(`${API_URL}/analytics/dashboard`);
    const data = await res.json();
    if (res.ok && data.success) {
      state.dashboardData = data.data;
      renderDashboard();
    }
  } catch (error) {
    console.error('Error fetching dashboard analytics:', error);
  }
}

function renderDashboard() {
  const d = state.dashboardData;
  if (!d) return;

  // Text Stats
  document.getElementById('stat-total-apps').innerText = d.totalApplications;
  document.getElementById('stat-interviews').innerText = d.totalInterviews;
  document.getElementById('stat-offers').innerText = d.totalOffers;
  document.getElementById('stat-match').innerText = `${d.averageMatchScore}%`;
  document.getElementById('stat-top-resume').innerText = d.topPerformingResume;
  
  // Find top performance rate
  const topPerf = d.resumePerformance.find(r => r.versionLabel === d.topPerformingResume);
  document.getElementById('stat-top-resume-conversion').innerText = topPerf 
    ? `${topPerf.conversionRate}% advancement rate`
    : '0% advancement rate';

  // Funnel chart render
  const funnelContainer = document.getElementById('funnel-container');
  funnelContainer.innerHTML = '';
  
  const stages = [
    { label: 'Saved', key: 'SAVED', color: 'bg-slate-500' },
    { label: 'Applied', key: 'APPLIED', color: 'bg-indigo-500' },
    { label: 'OA', key: 'OA', color: 'bg-amber-500' },
    { label: 'Technical Interview', key: 'TECHNICAL_INTERVIEW', color: 'bg-purple-500' },
    { label: 'HR Interview', key: 'HR_INTERVIEW', color: 'bg-fuchsia-500' },
    { label: 'Offer', key: 'OFFER', color: 'bg-emerald-500' },
    { label: 'Rejected', key: 'REJECTED', color: 'bg-rose-500' },
  ];

  stages.forEach(stage => {
    const count = d.stageBreakdown[stage.key] || 0;
    const percent = d.totalApplications > 0 ? Math.round((count / d.totalApplications) * 100) : 0;
    
    const row = document.createElement('div');
    row.className = 'flex flex-col gap-1.5';
    row.innerHTML = `
      <div class="flex items-center justify-between text-xs font-semibold">
        <span class="text-gray-400">${stage.label}</span>
        <span class="text-white">${count} (${percent}%)</span>
      </div>
      <div class="h-2 w-full bg-gray-950 rounded-full overflow-hidden border border-gray-900">
        <div class="h-full ${stage.color} rounded-full transition-all duration-500" style="width: ${percent}%"></div>
      </div>
    `;
    funnelContainer.appendChild(row);
  });

  // Top Missing Skills
  const skillsList = document.getElementById('missing-skills-list');
  skillsList.innerHTML = '';
  if (d.mostRequestedSkills.length === 0) {
    skillsList.innerHTML = '<p class="text-xs text-gray-500 text-center py-8">No skill discrepancies identified yet.</p>';
  } else {
    d.mostRequestedSkills.forEach(s => {
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between p-2.5 rounded-lg bg-gray-900/50 border border-gray-800/40 text-xs';
      row.innerHTML = `
        <span class="font-medium text-white px-2 py-0.5 rounded bg-gray-950 border border-gray-800">${s.skill}</span>
        <span class="text-gray-400">Missing in <strong class="text-indigo-400">${s.count}</strong> target roles</span>
      `;
      skillsList.appendChild(row);
    });
  }

  // Resume Performances list
  const resumesComp = document.getElementById('resumes-comparison-list');
  resumesComp.innerHTML = '';
  if (d.resumePerformance.length === 0) {
    resumesComp.innerHTML = '<p class="text-xs text-gray-500 text-center py-4">No resume versions compared yet.</p>';
  } else {
    d.resumePerformance.forEach(r => {
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between p-2.5 rounded-lg bg-gray-900/50 border border-gray-800/40 text-xs';
      row.innerHTML = `
        <span class="font-bold text-white">${r.versionLabel}</span>
        <div class="text-right">
          <span class="text-indigo-400 font-semibold block">${r.conversionRate}% Conversion</span>
          <span class="text-[10px] text-gray-500">${r.totalApplications} applied</span>
        </div>
      `;
      resumesComp.appendChild(row);
    });
  }
}

// ================= APPLICATIONS / KANBAN TRACKER =================
async function fetchApplications() {
  try {
    const res = await fetch(`${API_URL}/applications`);
    const data = await res.json();
    if (res.ok && data.success) {
      state.applications = data.data;
      renderTracker();
    }
  } catch (error) {
    console.error('Error fetching applications:', error);
  }
}

function renderTracker() {
  const columns = {
    SAVED: document.getElementById('column-SAVED'),
    APPLIED: document.getElementById('column-APPLIED'),
    OA: document.getElementById('column-OA'),
    INTERVIEWS: document.getElementById('column-INTERVIEWS'),
    OFFER: document.getElementById('column-OFFER'),
    REJECTED: document.getElementById('column-REJECTED'),
  };

  // Clear columns
  Object.values(columns).forEach(col => { col.innerHTML = ''; });

  // Counts
  const counts = { SAVED: 0, APPLIED: 0, OA: 0, INTERVIEWS: 0, OFFER: 0, REJECTED: 0 };

  state.applications.forEach(app => {
    // Map stage into columns (TECHNICAL_INTERVIEW & HR_INTERVIEW combine into INTERVIEWS column)
    let columnKey = app.status;
    if (app.status === 'TECHNICAL_INTERVIEW' || app.status === 'HR_INTERVIEW') {
      columnKey = 'INTERVIEWS';
    }

    if (!columns[columnKey]) return;
    counts[columnKey]++;

    const card = document.createElement('div');
    card.className = 'glass-card p-4 rounded-xl flex flex-col gap-3 shadow hover:shadow-indigo-500/5 hover:border-gray-700 transition duration-200';
    
    // Resume label badge if linked
    const resumeBadge = app.resume 
      ? `<span class="px-1.5 py-0.5 rounded bg-indigo-950 text-[10px] font-bold text-indigo-400 border border-indigo-900/30 truncate max-w-[120px]">${app.resume.versionLabel}</span>` 
      : `<span class="px-1.5 py-0.5 rounded bg-gray-900 text-[10px] text-gray-500 border border-gray-800">No Resume</span>`;

    // Match score badge or button
    let aiIndicator = '';
    const latestReport = app.aiReports && app.aiReports[0];
    const pollingJob = state.activeAnalysisPolls[app.id];

    if (pollingJob) {
      aiIndicator = `
        <div class="flex items-center gap-1.5 text-[11px] text-amber-400 font-semibold bg-amber-950/20 border border-amber-900/30 px-2 py-1 rounded-lg">
          <svg class="animate-spin h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 7.89H18"/></svg>
          AI Evaluating...
        </div>`;
    } else if (latestReport) {
      let scoreColor = 'text-rose-400 border-rose-900/30 bg-rose-950/20';
      if (latestReport.matchScore >= 80) scoreColor = 'text-emerald-400 border-emerald-900/30 bg-emerald-950/20';
      else if (latestReport.matchScore >= 60) scoreColor = 'text-amber-400 border-amber-900/30 bg-amber-950/20';

      aiIndicator = `
        <button onclick="openReportDrawer('${latestReport.id}')" class="flex items-center justify-between text-xs font-bold ${scoreColor} border px-2.5 py-1.5 rounded-lg w-full transition hover:scale-[1.02] cursor-pointer">
          <span>AI Compatibility:</span>
          <span>${latestReport.matchScore}%</span>
        </button>`;
    } else if (app.resumeId) {
      aiIndicator = `
        <button onclick="runAiAnalysis('${app.id}')" class="w-full py-1.5 rounded-lg bg-gray-900 hover:bg-indigo-950 border border-gray-800 hover:border-indigo-900 text-xs font-semibold text-gray-400 hover:text-indigo-400 transition cursor-pointer flex items-center justify-center gap-1">
          <svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
          Run AI Match
        </button>`;
    } else {
      aiIndicator = `<p class="text-[10px] text-gray-600 text-center">Attach a resume to analyze compatibility.</p>`;
    }

    card.innerHTML = `
      <div class="flex items-start justify-between gap-2">
        <div>
          <h4 class="font-bold text-white text-sm leading-tight truncate max-w-[170px]">${app.job.companyName}</h4>
          <span class="text-xs text-gray-400 block truncate max-w-[170px] mt-0.5">${app.job.jobTitle}</span>
        </div>
        <div class="flex flex-col gap-1 items-end">
          ${resumeBadge}
          <span class="text-[9px] text-gray-500">${new Date(app.dateApplied).toLocaleDateString(undefined, {month:'short', day:'numeric'})}</span>
        </div>
      </div>
      
      ${app.notes ? `<p class="text-xs text-gray-400 line-clamp-2 bg-gray-950/40 p-2 rounded-lg border border-gray-900">${app.notes}</p>` : ''}
      
      <!-- Stage Selector Dropdown -->
      <div class="flex items-center justify-between gap-2 border-t border-gray-850 pt-2.5">
        <select onchange="changeApplicationStage('${app.id}', this.value)" class="bg-gray-950 border border-gray-850 text-[10px] rounded p-1 text-gray-400 focus:outline-none focus:border-indigo-500 cursor-pointer">
          <option value="SAVED" ${app.status === 'SAVED' ? 'selected' : ''}>Saved</option>
          <option value="APPLIED" ${app.status === 'APPLIED' ? 'selected' : ''}>Applied</option>
          <option value="OA" ${app.status === 'OA' ? 'selected' : ''}>OA</option>
          <option value="TECHNICAL_INTERVIEW" ${app.status === 'TECHNICAL_INTERVIEW' ? 'selected' : ''}>Tech Interview</option>
          <option value="HR_INTERVIEW" ${app.status === 'HR_INTERVIEW' ? 'selected' : ''}>HR Interview</option>
          <option value="OFFER" ${app.status === 'OFFER' ? 'selected' : ''}>Offer</option>
          <option value="REJECTED" ${app.status === 'REJECTED' ? 'selected' : ''}>Rejected</option>
        </select>
        
        <div class="flex gap-2">
          <button onclick="openEditJobModal('${app.id}')" class="p-1 rounded bg-gray-900 border border-gray-850 hover:bg-gray-800 text-gray-400 hover:text-white cursor-pointer" title="Edit">
            <svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
          </button>
          <button onclick="deleteApplication('${app.id}')" class="p-1 rounded bg-gray-900 border border-gray-850 hover:bg-gray-800 text-gray-400 hover:text-rose-400 cursor-pointer" title="Delete">
            <svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
          </button>
        </div>
      </div>
      
      <!-- AI analysis box -->
      <div class="border-t border-gray-850 pt-2.5 mt-0.5">
        ${aiIndicator}
      </div>
    `;
    columns[columnKey].appendChild(card);
  });

  // Update counts tags
  document.getElementById('count-saved').innerText = counts.SAVED;
  document.getElementById('count-applied').innerText = counts.APPLIED;
  document.getElementById('count-oa').innerText = counts.OA;
  document.getElementById('count-interview').innerText = counts.INTERVIEWS;
  document.getElementById('count-offer').innerText = counts.OFFER;
  document.getElementById('count-rejected').innerText = counts.REJECTED;

  // Render placeholders if empty
  Object.entries(columns).forEach(([key, col]) => {
    if (col.innerHTML === '') {
      col.innerHTML = `
        <div class="border border-dashed border-gray-800/40 rounded-xl p-8 text-center text-xs text-gray-600">
          No items.
        </div>`;
    }
  });
}

async function changeApplicationStage(appId, newStatus) {
  try {
    const res = await fetch(`${API_URL}/applications/${appId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus }),
    });
    
    if (res.ok) {
      await fetchApplications();
    } else {
      const data = await res.json();
      alert(data.error?.message || 'Failed to update status.');
    }
  } catch (error) {
    console.error('Stage change error:', error);
  }
}

async function deleteApplication(appId) {
  if (!confirm('Are you sure you want to delete this job application? This action will remove all related AI matches and history.')) return;
  
  showLoader('Deleting application...');
  try {
    const res = await fetch(`${API_URL}/applications/${appId}`, { method: 'DELETE' });
    if (res.ok) {
      await fetchApplications();
    } else {
      const data = await res.json();
      alert(data.error?.message || 'Delete failed.');
    }
  } catch (error) {
    console.error('Delete application error:', error);
  } finally {
    hideLoader();
  }
}

// ================= JOB MODAL HANDLING =================
async function openAddJobModal() {
  document.getElementById('modal-job-title').innerText = 'Track New Application';
  document.getElementById('form-job').reset();
  document.getElementById('job-app-id').value = '';
  
  // Populate resumes dropdown
  await loadResumesDropdown();
  
  document.getElementById('modal-job').classList.remove('hidden');
}

async function openEditJobModal(appId) {
  document.getElementById('modal-job-title').innerText = 'Modify Application Details';
  showLoader('Fetching application details...');
  
  try {
    // Populate resumes dropdown first
    await loadResumesDropdown();

    const res = await fetch(`${API_URL}/applications/${appId}`);
    const data = await res.json();
    
    if (res.ok && data.success) {
      const app = data.data;
      document.getElementById('job-app-id').value = app.id;
      document.getElementById('job-company').value = app.job.companyName;
      document.getElementById('job-role').value = app.job.jobTitle;
      document.getElementById('job-link').value = app.job.jobLink || '';
      document.getElementById('job-location').value = app.job.location || '';
      document.getElementById('job-salary').value = app.job.salary || '';
      document.getElementById('job-status').value = app.status;
      document.getElementById('job-resume-link').value = app.resumeId || '';
      document.getElementById('job-description').value = app.job.jobDescription;
      document.getElementById('job-notes').value = app.notes || '';
      
      document.getElementById('modal-job').classList.remove('hidden');
    } else {
      alert(data.error?.message || 'Failed to get details.');
    }
  } catch (error) {
    console.error(error);
  } finally {
    hideLoader();
  }
}

function closeJobModal() {
  document.getElementById('modal-job').classList.add('hidden');
}

async function loadResumesDropdown() {
  const dropdown = document.getElementById('job-resume-link');
  dropdown.innerHTML = '<option value="">-- Choose Resume --</option>';
  
  try {
    const res = await fetch(`${API_URL}/resumes`);
    const data = await res.json();
    
    if (res.ok && data.success) {
      state.resumes = data.data;
      state.resumes.forEach(r => {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.innerText = `${r.versionLabel} (${r.fileName})`;
        dropdown.appendChild(opt);
      });
    }
  } catch (error) {
    console.error('Error listing resumes:', error);
  }
}

async function submitJobForm(e) {
  e.preventDefault();
  const appId = document.getElementById('job-app-id').value;

  const payload = {
    companyName: document.getElementById('job-company').value,
    jobTitle: document.getElementById('job-role').value,
    jobLink: document.getElementById('job-link').value,
    location: document.getElementById('job-location').value,
    salary: document.getElementById('job-salary').value,
    status: document.getElementById('job-status').value,
    resumeId: document.getElementById('job-resume-link').value || null,
    jobDescription: document.getElementById('job-description').value,
    notes: document.getElementById('job-notes').value,
  };

  showLoader('Saving tracker details...');
  try {
    let res;
    if (appId) {
      // Update
      res = await fetch(`${API_URL}/applications/${appId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } else {
      // Create
      res = await fetch(`${API_URL}/applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    }

    const data = await res.json();
    if (res.ok && data.success) {
      closeJobModal();
      if (state.activeView === 'tracker') await fetchApplications();
      else switchView('tracker');
    } else {
      alert(data.error?.message || 'Failed to save application.');
    }
  } catch (error) {
    alert('Communication error.');
  } finally {
    hideLoader();
  }
}

// ================= RESUMES MANAGEMENT =================
async function fetchResumes() {
  try {
    const res = await fetch(`${API_URL}/resumes`);
    const data = await res.json();
    if (res.ok && data.success) {
      state.resumes = data.data;
      renderResumes();
    }
  } catch (error) {
    console.error(error);
  }
}

function renderResumes() {
  const container = document.getElementById('resumes-list-container');
  container.innerHTML = '';

  if (state.resumes.length === 0) {
    container.innerHTML = '<p class="text-xs text-gray-500 text-center py-12">No resumes uploaded yet. Upload your first PDF to begin matching.</p>';
    return;
  }

  state.resumes.forEach(r => {
    const item = document.createElement('div');
    item.className = 'glass-card p-4 rounded-xl flex items-center justify-between hover:border-gray-700 transition duration-200';
    item.innerHTML = `
      <div class="flex items-center gap-3.5">
        <div class="h-10 w-10 rounded-lg bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
          <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>
        </div>
        <div>
          <h4 class="text-sm font-bold text-white">${r.versionLabel}</h4>
          <span class="text-xs text-gray-500 block truncate max-w-[280px] mt-0.5">${r.fileName}</span>
          <span class="text-[10px] text-indigo-400 block mt-1">Uploaded on ${new Date(r.createdAt).toLocaleDateString()}</span>
        </div>
      </div>
      
      <button onclick="deleteResume('${r.id}')" class="p-2 rounded bg-gray-900 border border-gray-850 hover:bg-gray-800 text-gray-400 hover:text-rose-400 cursor-pointer" title="Delete Resume">
        <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
      </button>
    `;
    container.appendChild(item);
  });
}

function handleFileSelect(input) {
  const filePlaceholder = document.getElementById('upload-placeholder');
  const fileSelected = document.getElementById('upload-selected');
  const filenameSpan = document.getElementById('selected-filename');

  if (input.files && input.files[0]) {
    filenameSpan.innerText = input.files[0].name;
    filePlaceholder.classList.add('hidden');
    fileSelected.classList.remove('hidden');
  }
}

function resetFileSelect(e) {
  if (e) e.preventDefault();
  const input = document.getElementById('resume-file');
  input.value = '';
  document.getElementById('upload-placeholder').classList.remove('hidden');
  document.getElementById('upload-selected').classList.add('hidden');
}

async function submitResumeUpload(e) {
  e.preventDefault();
  const label = document.getElementById('resume-label').value;
  const fileInput = document.getElementById('resume-file');

  if (!fileInput.files || !fileInput.files[0]) {
    return alert('Please select a PDF file.');
  }

  const formData = new FormData();
  formData.append('versionLabel', label);
  formData.append('resume', fileInput.files[0]);

  showLoader('Extracting text and parsing PDF...');
  try {
    const res = await fetch(`${API_URL}/resumes`, {
      method: 'POST',
      body: formData, // Fetch automatically configures multipart/form-data for FormData object
    });

    const data = await res.json();
    if (res.ok && data.success) {
      document.getElementById('form-upload-resume').reset();
      resetFileSelect();
      await fetchResumes();
    } else {
      alert(data.error?.message || 'Resume upload failed.');
    }
  } catch (error) {
    alert('Communication error.');
  } finally {
    hideLoader();
  }
}

async function deleteResume(resumeId) {
  if (!confirm('Are you sure you want to delete this resume version? This will unlink it from active job trackers.')) return;
  
  showLoader('Deleting resume...');
  try {
    const res = await fetch(`${API_URL}/resumes/${resumeId}`, { method: 'DELETE' });
    if (res.ok) {
      await fetchResumes();
    } else {
      const data = await res.json();
      alert(data.error?.message || 'Failed to delete resume.');
    }
  } catch (error) {
    console.error(error);
  } finally {
    hideLoader();
  }
}

// ================= AI MATCHING & QUEUE POLLING =================
async function runAiAnalysis(appId) {
  try {
    const res = await fetch(`${API_URL}/analysis/match`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ applicationId: appId }),
    });

    const data = await res.json();
    if (res.ok && data.success) {
      const jobId = data.data.jobId;
      
      // Save poll record in state
      state.activeAnalysisPolls[appId] = jobId;
      renderTracker(); // update card state to "AI Evaluating..."

      // Start polling
      startPollingAnalysisJob(appId, jobId);
    } else {
      alert(data.error?.message || 'Failed to run analysis.');
    }
  } catch (error) {
    console.error('Trigger analysis error:', error);
  }
}

function startPollingAnalysisJob(appId, jobId) {
  const pollInterval = setInterval(async () => {
    try {
      const res = await fetch(`${API_URL}/analysis/status/${jobId}`);
      const data = await res.json();
      
      if (res.ok && data.success) {
        const status = data.data.status;
        
        if (status === 'completed' || status === 'failed') {
          // Clear poll interval
          clearInterval(pollInterval);
          delete state.activeAnalysisPolls[appId];
          
          // Refresh lists
          await fetchApplications();
          fetchNotifications();

          if (status === 'completed') {
            console.log(`AI Job completed for application ${appId}`);
          } else {
            console.error(`AI Job failed:`, data.data.failedReason);
            alert(`AI Analysis failed: ${data.data.failedReason || 'Unknown error'}`);
          }
        }
      } else {
        clearInterval(pollInterval);
        delete state.activeAnalysisPolls[appId];
        renderTracker();
      }
    } catch (error) {
      clearInterval(pollInterval);
      delete state.activeAnalysisPolls[appId];
      renderTracker();
    }
  }, 3000); // Poll every 3 seconds
}

// ================= AI REPORT DRAWER VISUALIZER =================
async function openReportDrawer(reportId) {
  showLoader('Loading AI compatibility breakdown...');
  try {
    const res = await fetch(`${API_URL}/analysis/report/${reportId}`);
    const data = await res.json();

    if (res.ok && data.success) {
      const r = data.data;
      const details = r.details;
      
      // Update labels
      document.getElementById('report-job-details').innerText = `${r.application.job.companyName} — ${r.application.job.jobTitle}`;
      document.getElementById('report-score').innerText = `${r.matchScore}%`;
      document.getElementById('report-explanation').innerText = details.explanation || 'Verdict complete.';
      
      // Score container boundary ring adjustment
      const scoreCircle = document.getElementById('report-score').parentElement;
      scoreCircle.className = `relative flex items-center justify-center h-20 w-20 rounded-full border-4 bg-opacity-5 ${
        r.matchScore >= 80 ? 'border-emerald-500 bg-emerald-500' : r.matchScore >= 60 ? 'border-amber-500 bg-amber-500' : 'border-rose-500 bg-rose-500'
      }`;

      // Strengths
      const strengthsList = document.getElementById('report-strengths');
      strengthsList.innerHTML = '';
      if (details.strengths && details.strengths.length > 0) {
        details.strengths.forEach(s => {
          const li = document.createElement('li');
          li.innerText = s;
          strengthsList.appendChild(li);
        });
      } else {
        strengthsList.innerHTML = '<li>None identified.</li>';
      }

      // Weaknesses
      const weaknessesList = document.getElementById('report-weaknesses');
      weaknessesList.innerHTML = '';
      if (details.weaknesses && details.weaknesses.length > 0) {
        details.weaknesses.forEach(w => {
          const li = document.createElement('li');
          li.innerText = w;
          weaknessesList.appendChild(li);
        });
      } else {
        weaknessesList.innerHTML = '<li>None identified.</li>';
      }

      // Skills Gap Badges
      const skillsGap = document.getElementById('report-skills-gap');
      skillsGap.innerHTML = '';
      if (details.missingSkills && details.missingSkills.length > 0) {
        details.missingSkills.forEach(s => {
          const span = document.createElement('span');
          span.className = 'px-2.5 py-1 rounded bg-rose-950/40 border border-rose-900/30 text-rose-400 font-semibold text-[10px] uppercase tracking-wider';
          span.innerText = s;
          skillsGap.appendChild(span);
        });
      } else {
        skillsGap.innerHTML = '<span class="text-xs text-gray-500 pl-1">No major technology gap identified. Excellent match!</span>';
      }

      // Weekly plan
      const roadmapPlan = document.getElementById('report-roadmap-plan');
      roadmapPlan.innerHTML = '';
      if (details.roadmap && details.roadmap.weeklyPlan) {
        details.roadmap.weeklyPlan.forEach(p => {
          const li = document.createElement('li');
          li.innerText = p;
          roadmapPlan.appendChild(li);
        });
      }

      // Recommended project
      const projectRec = document.getElementById('report-roadmap-project');
      projectRec.innerText = (details.roadmap && details.roadmap.projectRecommendations) || 'No specific project recommended.';

      // Open drawer
      document.getElementById('drawer-report').classList.remove('hidden');
    } else {
      alert(data.error?.message || 'Failed to open report.');
    }
  } catch (error) {
    console.error(error);
  } finally {
    hideLoader();
  }
}

function closeReportDrawer() {
  document.getElementById('drawer-report').classList.add('hidden');
}

// ================= NOTIFICATIONS MANAGEMENT =================
function toggleNotifications() {
  const dropdown = document.getElementById('notifications-dropdown');
  dropdown.classList.toggle('hidden');
}

// Close notifications dropdown on click outside
window.addEventListener('click', (e) => {
  const dropdown = document.getElementById('notifications-dropdown');
  const bellBtn = dropdown.previousElementSibling;
  
  if (!dropdown.classList.contains('hidden') && !dropdown.contains(e.target) && !bellBtn.contains(e.target)) {
    dropdown.classList.add('hidden');
  }
});

async function fetchNotifications() {
  try {
    const res = await fetch(`${API_URL}/notifications`);
    const data = await res.json();
    if (res.ok && data.success) {
      state.notifications = data.data;
      renderNotifications();
    }
  } catch (error) {
    console.error('Error fetching notifications:', error);
  }
}

function renderNotifications() {
  const unreadList = state.notifications.filter(n => !n.isRead);
  const unreadCountBadge = document.getElementById('unread-count');

  if (unreadList.length > 0) {
    unreadCountBadge.innerText = unreadList.length;
    unreadCountBadge.classList.remove('hidden');
  } else {
    unreadCountBadge.classList.add('hidden');
  }

  const listContainer = document.getElementById('notifications-list');
  listContainer.innerHTML = '';

  if (state.notifications.length === 0) {
    listContainer.innerHTML = '<p class="text-xs text-gray-500 text-center py-4">No notifications yet.</p>';
    return;
  }

  state.notifications.forEach(n => {
    const item = document.createElement('div');
    
    // Configure colors based on alert type
    let borderTheme = 'border-gray-800';
    let iconTheme = 'text-gray-400 bg-gray-900';
    let dotIndicator = '';

    if (n.type === 'SUCCESS') {
      borderTheme = 'border-emerald-950 bg-emerald-950/5';
      iconTheme = 'text-emerald-400 bg-emerald-950/20';
    } else if (n.type === 'ERROR') {
      borderTheme = 'border-rose-950 bg-rose-950/5';
      iconTheme = 'text-rose-400 bg-rose-950/20';
    }

    if (!n.isRead) {
      dotIndicator = `<span class="h-2 w-2 rounded-full bg-indigo-500 block shrink-0"></span>`;
    }

    item.className = `p-3 rounded-lg border ${borderTheme} flex gap-3 items-start text-xs transition hover:bg-gray-900/40 relative`;
    item.innerHTML = `
      <div class="h-7 w-7 rounded-lg ${iconTheme} flex items-center justify-center shrink-0">
        <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
      </div>
      <div class="flex-grow pr-3">
        <h5 class="font-bold text-white mb-0.5 flex items-center gap-1.5">${n.title}</h5>
        <p class="text-[11px] text-gray-400 leading-snug">${n.message}</p>
        <span class="text-[9px] text-gray-500 mt-1 block">${new Date(n.createdAt).toLocaleTimeString(undefined, {hour: '2-digit', minute:'2-digit'})}</span>
      </div>
      
      <!-- Mark Read and status dots -->
      <div class="flex flex-col items-end justify-between h-full absolute right-2.5 top-2.5 bottom-2.5">
        ${dotIndicator}
        ${!n.isRead ? `<button onclick="markNotificationAsRead('${n.id}', event)" class="text-[10px] text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer select-none">Dismiss</button>` : ''}
      </div>
    `;
    listContainer.appendChild(item);
  });
}

async function markNotificationAsRead(id, event) {
  if (event) event.stopPropagation();
  try {
    const res = await fetch(`${API_URL}/notifications/${id}/read`, {
      method: 'PATCH',
    });
    if (res.ok) {
      await fetchNotifications();
      if (state.activeView === 'tracker') {
        await fetchApplications(); // refreshes report visual status indicators
      }
    }
  } catch (error) {
    console.error('Mark read error:', error);
  }
}

async function markAllNotificationsRead() {
  try {
    const res = await fetch(`${API_URL}/notifications/read-all`, {
      method: 'PATCH',
    });
    if (res.ok) {
      await fetchNotifications();
      if (state.activeView === 'tracker') {
        await fetchApplications();
      }
    }
  } catch (error) {
    console.error('Mark all read error:', error);
  }
}

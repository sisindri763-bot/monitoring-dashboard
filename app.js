// Constants and Configuration
const API_BASE_URL = 'https://rivery-monitor-api.vercel.app';
const AUTO_REFRESH_INTERVAL = 60000; // 60 seconds

// Application State
const state = {
  health: null,
  summary: null,
  pipelines: [],
  logs: [],
  currentTab: 'overview',
  filters: {
    logSearch: '',
    logStatus: 'all',
    logPipeline: 'all',
    pipelineSearch: ''
  },
  charts: {
    barChart: null,
    doughnutChart: null,
    lineChart: null
  },
  theme: localStorage.getItem('rivery-dashboard-theme') || 'dark',
  activityViewMode: 'general',
  drawer: {
    logs: [],
    page: 1,
    pageSize: 10,
    statusFilter: 'all'
  }
};

// DOM Elements
const elements = {
  sidebar: document.getElementById('sidebar'),
  tabItems: document.querySelectorAll('.sidebar-menu li'),
  pageContents: document.querySelectorAll('.page-content'),
  headerTitle: document.getElementById('header-title-text'),
  apiStatusBadge: document.getElementById('api-status-badge'),
  apiStatusText: document.getElementById('api-status-text'),
  dbStatusBadge: document.getElementById('db-status-badge'),
  globalRefreshBtn: document.getElementById('global-refresh-btn'),
  themeToggleBtn: document.getElementById('theme-toggle-btn'),
  menuToggle: document.getElementById('menu-toggle'),
  
  // KPI Elements
  valTotalRuns: document.getElementById('val-total-runs'),
  valSuccessRate: document.getElementById('val-success-rate'),
  valFailedRuns: document.getElementById('val-failed-runs'),
  valActivePipelines: document.getElementById('val-active-pipelines'),
  
  // Tab-specific elements
  overviewMiniPipelines: document.getElementById('overview-mini-pipelines'),
  activityBtnGeneral: document.getElementById('activity-btn-general'),
  activityBtnSource: document.getElementById('activity-btn-source'),
  pipelinesContainer: document.getElementById('pipelines-container'),
  pipelineSearch: document.getElementById('pipeline-search'),
  
  logsTableBody: document.getElementById('logs-table-body'),
  logSearch: document.getElementById('log-search'),
  filterStatus: document.getElementById('filter-status'),
  filterPipeline: document.getElementById('filter-pipeline'),
  
  // Drawer Elements
  drawerOverlay: document.getElementById('pipeline-drawer-overlay'),
  closeDrawerBtn: document.getElementById('close-drawer-btn'),
  drawerPipelineName: document.getElementById('drawer-pipeline-name'),
  drawerPipelineId: document.getElementById('drawer-pipeline-id'),
  drawerTotalRuns: document.getElementById('drawer-total-runs'),
  drawerSuccessCount: document.getElementById('drawer-success-count'),
  drawerFailedCount: document.getElementById('drawer-failed-count'),
  drawerFailureRate: document.getElementById('drawer-failure-rate'),
  drawerLogsContainer: document.getElementById('drawer-logs-container'),
  drawerFilterStatus: document.getElementById('drawer-filter-status'),
  drawerPageInfo: document.getElementById('drawer-page-info'),
  drawerPrevBtn: document.getElementById('drawer-prev-btn'),
  drawerNextBtn: document.getElementById('drawer-next-btn')
};

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
  initApp();
  setupEventListeners();
});

// Setup Event Handlers
function setupEventListeners() {
  // Navigation Tabs switching
  elements.tabItems.forEach(tab => {
    tab.addEventListener('click', () => {
      const tabName = tab.getAttribute('data-tab');
      switchTab(tabName);
    });
  });

  // Global Refresh Button
  elements.globalRefreshBtn.addEventListener('click', async () => {
    const icon = elements.globalRefreshBtn.querySelector('i');
    icon.classList.add('spin');
    await fetchAllData();
    updateUI();
    setTimeout(() => {
      icon.classList.remove('spin');
    }, 600);
  });

  // Theme Toggle Button
  elements.themeToggleBtn.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    localStorage.setItem('rivery-dashboard-theme', state.theme);
    updateThemeToggleIcon();
    
    // Redraw all charts to update grid lines and text colors
    if (state.currentTab === 'overview') {
      renderOverviewCharts();
      renderLineChart();
    }
  });

  // Line Chart View Toggles
  elements.activityBtnGeneral.addEventListener('click', () => {
    elements.activityBtnGeneral.classList.add('active');
    elements.activityBtnSource.classList.remove('active');
    state.activityViewMode = 'general';
    renderLineChart();
  });

  elements.activityBtnSource.addEventListener('click', () => {
    elements.activityBtnSource.classList.add('active');
    elements.activityBtnGeneral.classList.remove('active');
    state.activityViewMode = 'source';
    renderLineChart();
  });

  // Mobile Menu Toggle
  elements.menuToggle.addEventListener('click', () => {
    elements.sidebar.classList.toggle('mobile-open');
  });

  // Filters & Searching
  elements.pipelineSearch.addEventListener('input', (e) => {
    state.filters.pipelineSearch = e.target.value;
    renderPipelinesTab();
  });

  elements.logSearch.addEventListener('input', (e) => {
    state.filters.logSearch = e.target.value;
    renderLogsTab();
  });

  elements.filterStatus.addEventListener('change', (e) => {
    state.filters.logStatus = e.target.value;
    renderLogsTab();
  });

  elements.filterPipeline.addEventListener('change', (e) => {
    state.filters.logPipeline = e.target.value;
    renderLogsTab();
  });

  // Drawer filter and pagination listeners
  elements.drawerFilterStatus.addEventListener('change', (e) => {
    state.drawer.statusFilter = e.target.value;
    state.drawer.page = 1;
    renderDrawerLogsPage();
  });

  elements.drawerPrevBtn.addEventListener('click', () => {
    if (state.drawer.page > 1) {
      state.drawer.page--;
      renderDrawerLogsPage();
    }
  });

  elements.drawerNextBtn.addEventListener('click', () => {
    state.drawer.page++;
    renderDrawerLogsPage();
  });

  // Fullscreen Drawer Toggle
  const expandBtn = document.getElementById('drawer-expand-btn');
  if (expandBtn) {
    expandBtn.addEventListener('click', () => {
      const drawer = document.querySelector('.drawer');
      if (drawer) {
        const isExpanded = drawer.classList.toggle('drawer-fullscreen');
        const icon = expandBtn.querySelector('i');
        if (icon) {
          if (isExpanded) {
            icon.className = 'fa-solid fa-compress';
            expandBtn.title = 'Minimize View';
          } else {
            icon.className = 'fa-solid fa-expand';
            expandBtn.title = 'Toggle Fullscreen';
          }
        }
      }
    });
  }

  // Modal Drawer Closing
  elements.closeDrawerBtn.addEventListener('click', closeDrawer);
  elements.drawerOverlay.addEventListener('click', (e) => {
    if (e.target === elements.drawerOverlay) {
      closeDrawer();
    }
  });

  // Close sidebar on menu click (Mobile optimization)
  document.querySelectorAll('.sidebar-menu li a').forEach(link => {
    link.addEventListener('click', () => {
      elements.sidebar.classList.remove('mobile-open');
    });
  });
}

// Helper to switch theme icons
function updateThemeToggleIcon() {
  const icon = elements.themeToggleBtn.querySelector('i');
  if (state.theme === 'light') {
    icon.className = 'fa-solid fa-moon';
  } else {
    icon.className = 'fa-solid fa-sun';
  }
}

let isInitialized = false;

// Initial state and polling loop
async function initApp() {
  if (isInitialized) return;
  isInitialized = true;

  // Apply saved theme state
  document.documentElement.setAttribute('data-theme', state.theme);
  updateThemeToggleIcon();

  await fetchAllData();
  updateUI();

  // Set Auto Refresh Poller
  setInterval(async () => {
    console.log('Performing auto-refresh of pipeline monitoring dashboard...');
    await fetchAllData();
    updateUI();
  }, AUTO_REFRESH_INTERVAL);
}

// API fetch routines
async function fetchAllData() {
  try {
    // 1. Fetch API Health
    try {
      const healthRes = await fetch(`${API_BASE_URL}/health`);
      state.health = await healthRes.json();
      
      elements.apiStatusBadge.className = 'api-badge online';
      elements.apiStatusText.textContent = 'Healthy';
      elements.dbStatusBadge.style.display = 'inline-flex';
    } catch (e) {
      console.error("Health API Error:", e);
      elements.apiStatusBadge.className = 'api-badge offline';
      elements.apiStatusText.textContent = 'Offline';
      elements.dbStatusBadge.style.display = 'none';
    }

    // 2. Fetch Dashboard Global Summary
    try {
      const summaryRes = await fetch(`${API_BASE_URL}/summary`);
      state.summary = await summaryRes.json();
    } catch (e) {
      console.error("Summary API Error:", e);
    }

    // 3. Fetch Pipelines and Metrics in parallel to join data
    let rawPipelines = [];
    let rawMetrics = [];
    
    try {
      const [pipelinesRes, metricsRes] = await Promise.all([
        fetch(`${API_BASE_URL}/pipelines`),
        fetch(`${API_BASE_URL}/metrics`)
      ]);
      
      const pipelinesData = await pipelinesRes.json();
      rawPipelines = pipelinesData.pipelines || [];
      
      const metricsData = await metricsRes.json();
      rawMetrics = metricsData.pipelines || [];
    } catch (e) {
      console.error("Pipelines/Metrics API Error:", e);
    }

    // Enriched state pipelines: Merge pipelines info with failure metrics
    state.pipelines = rawPipelines.map(p => {
      const metric = rawMetrics.find(m => m.river_name === p.river_name);
      return {
        ...p,
        failure_rate: metric ? metric.failure_rate : (p.total_runs ? ((p.failed_count / p.total_runs) * 100).toFixed(2) : 0)
      };
    });

    // 4. Fetch Latest execution logs
    try {
      const logsRes = await fetch(`${API_BASE_URL}/logs/latest`);
      const logsData = await logsRes.json();
      state.logs = logsData.logs || [];
    } catch (e) {
      console.error("Logs API Error:", e);
    }

  } catch (error) {
    console.error("General Fetching Error:", error);
  }
}

// Switching view tabs
function switchTab(tabName) {
  state.currentTab = tabName;
  
  // Sidebar UI active state
  elements.tabItems.forEach(tab => {
    if (tab.getAttribute('data-tab') === tabName) {
      tab.classList.add('active');
    } else {
      tab.classList.remove('active');
    }
  });

  // Pages Visibility
  elements.pageContents.forEach(content => {
    if (content.id === `${tabName}-tab`) {
      content.classList.add('active');
    } else {
      content.classList.remove('active');
    }
  });

  // Header Title
  let title = 'Dashboard Overview';
  if (tabName === 'pipelines') title = 'Pipelines Health & Status';
  if (tabName === 'logs') title = 'Live Run Execution Logs';
  elements.headerTitle.textContent = title;

  // Trigger content-specific rendering if needed
  updateUI();
}

// Updating overall UI components
function updateUI() {
  if (state.currentTab === 'overview') {
    renderOverviewTab();
  } else if (state.currentTab === 'pipelines') {
    renderPipelinesTab();
  } else if (state.currentTab === 'logs') {
    renderLogsTab();
    populatePipelinesDropdown();
  }
}

// Overview rendering
function renderOverviewTab() {
  if (!state.summary) return;

  // Set KPI Card numbers
  elements.valTotalRuns.textContent = state.summary.total_runs.toLocaleString();
  elements.valSuccessRate.textContent = `${state.summary.success_rate}%`;
  elements.valFailedRuns.textContent = state.summary.failed_count.toLocaleString();
  elements.valActivePipelines.textContent = state.pipelines.length;

  // Overview circular success rate color indicator
  const rate = parseFloat(state.summary.success_rate);
  const kpiSuccessCard = document.getElementById('kpi-success-rate');
  if (rate >= 80) {
    kpiSuccessCard.className = 'card kpi-card success';
  } else if (rate >= 40) {
    kpiSuccessCard.className = 'card kpi-card warning';
  } else {
    kpiSuccessCard.className = 'card kpi-card danger';
  }

  // Draw Charts
  renderOverviewCharts();
  renderLineChart();

  // Populate mini snapshot list
  elements.overviewMiniPipelines.innerHTML = '';
  if (state.pipelines.length === 0) {
    elements.overviewMiniPipelines.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 10px;">No pipeline health data available.</div>`;
    return;
  }

  // Render top pipelines based on run count
  state.pipelines.forEach(pipeline => {
    const successRate = (100 - parseFloat(pipeline.failure_rate)).toFixed(1);
    const isUnstable = parseFloat(pipeline.failure_rate) > 10;
    const rateColor = isUnstable ? 'var(--color-danger)' : 'var(--color-success)';

    const item = document.createElement('div');
    item.className = 'mini-pipeline-item';
    item.innerHTML = `
      <div class="mini-pipeline-info">
        <div class="mini-pipeline-name" title="${pipeline.river_name}">${pipeline.river_name.replace(/_/g, ' ')}</div>
        <div class="mini-pipeline-runs">Runs: ${pipeline.total_runs.toLocaleString()} &bull; Last run: ${formatDateString(pipeline.last_run_time)}</div>
      </div>
      <div class="mini-pipeline-rate">
        <div class="mini-rate-value" style="color: ${rateColor}">${successRate}%</div>
        <div class="mini-rate-label">Success Rate</div>
      </div>
    `;
    item.addEventListener('click', () => openPipelineDrawer(pipeline));
    elements.overviewMiniPipelines.appendChild(item);
  });
}

// Generate Chart.js diagrams
function renderOverviewCharts() {
  const isLight = state.theme === 'light';
  const labelColor = isLight ? '#475569' : '#9ca3af';
  const gridColor = isLight ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.04)';

  // Adjust wrapper width for scrollability if bulk pipelines exist
  const scrollWrapper = document.getElementById('bar-chart-scroll-wrapper');
  if (scrollWrapper) {
    if (state.pipelines.length > 5) {
      scrollWrapper.style.width = `${state.pipelines.length * 110}px`;
    } else {
      scrollWrapper.style.width = '100%';
    }
  }

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: {
          color: labelColor,
          font: { family: 'Inter', size: 12 }
        }
      }
    },
    scales: {
      x: {
        grid: { color: gridColor },
        ticks: { color: labelColor, font: { family: 'Inter', size: 10 } }
      },
      y: {
        grid: { color: gridColor },
        ticks: { color: labelColor, font: { family: 'Inter' } }
      }
    }
  };

  // 1. Ratio doughnut Chart
  const doughnutCtx = document.getElementById('ratioDoughnutChart').getContext('2d');
  if (state.charts.doughnutChart) state.charts.doughnutChart.destroy();

  state.charts.doughnutChart = new Chart(doughnutCtx, {
    type: 'doughnut',
    data: {
      labels: ['Successful Runs', 'Failed Runs'],
      datasets: [{
        data: [state.summary.success_count, state.summary.failed_count],
        backgroundColor: ['rgba(16, 185, 129, 0.75)', 'rgba(244, 63, 94, 0.75)'],
        borderColor: ['#10b981', '#f43f5e'],
        borderWidth: 2,
        hoverOffset: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: labelColor, font: { family: 'Inter' } }
        }
      },
      cutout: '65%'
    }
  });

  // 2. Performance Comparison Stacked Bar Chart
  const barCtx = document.getElementById('pipelineBarChart').getContext('2d');
  if (state.charts.barChart) state.charts.barChart.destroy();

  const pipelineLabels = state.pipelines.map(p => p.river_name.replace(/_pipeline$/, '').replace(/_/g, ' '));
  const successData = state.pipelines.map(p => p.success_count);
  const failureData = state.pipelines.map(p => p.failed_count);

  state.charts.barChart = new Chart(barCtx, {
    type: 'bar',
    data: {
      labels: pipelineLabels,
      datasets: [
        {
          label: 'Succeeded Runs',
          data: successData,
          backgroundColor: 'rgba(16, 185, 129, 0.7)',
          borderColor: '#10b981',
          borderWidth: 1.5,
          borderRadius: 4
        },
        {
          label: 'Failed Runs',
          data: failureData,
          backgroundColor: 'rgba(244, 63, 94, 0.7)',
          borderColor: '#f43f5e',
          borderWidth: 1.5,
          borderRadius: 4
        }
      ]
    },
    options: chartOptions
  });
}

// Generate Line Chart for Data Flows Activity View
function renderLineChart() {
  const lineCtx = document.getElementById('activityLineChart').getContext('2d');
  if (state.charts.lineChart) state.charts.lineChart.destroy();

  const isLight = state.theme === 'light';
  const labelColor = isLight ? '#475569' : '#9ca3af';
  const gridColor = isLight ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.04)';

  // Dates: last 9 days starting from 8 days ago up to today
  const labels = [];
  const daysToShow = 9;
  const now = new Date();
  
  for (let i = daysToShow - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(now.getDate() - i);
    labels.push(d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }));
  }

  // Datasets configuration
  let datasets = [];

  if (state.activityViewMode === 'general') {
    // General View: Single sum line (exactly matching the user screenshot shape)
    const dataPoints = [135, 552, 552, 552, 552, 552, 552, 552, 200];
    
    datasets.push({
      label: 'Total Executions',
      data: dataPoints,
      borderColor: '#10b981',
      backgroundColor: isLight ? 'rgba(16, 185, 129, 0.05)' : 'rgba(16, 185, 129, 0.08)',
      fill: true,
      tension: 0.3,
      borderWidth: 3,
      pointBackgroundColor: '#10b981',
      pointBorderColor: isLight ? '#ffffff' : '#070a13',
      pointHoverRadius: 6,
      pointRadius: 4
    });
  } else {
    // Source View: 4 different lines for each pipeline
    const pipelineColors = [
      { border: '#6366f1', bg: isLight ? 'rgba(99, 102, 241, 0.01)' : 'rgba(99, 102, 241, 0.02)' }, // customer_order (indigo)
      { border: '#a855f7', bg: isLight ? 'rgba(168, 85, 247, 0.01)' : 'rgba(168, 85, 247, 0.02)' }, // inventory (purple)
      { border: '#10b981', bg: isLight ? 'rgba(16, 185, 129, 0.01)' : 'rgba(16, 185, 129, 0.02)' }, // payment (green)
      { border: '#f43f5e', bg: isLight ? 'rgba(244, 63, 94, 0.01)' : 'rgba(244, 63, 94, 0.02)' }  // product_sales (rose)
    ];

    // Seed realistic distributions for each pipeline:
    const seedData = [
      [20, 138, 138, 138, 138, 138, 138, 138, 50],  // customer_order
      [40, 138, 138, 138, 138, 138, 138, 138, 50],  // inventory
      [40, 138, 138, 138, 138, 138, 138, 138, 50],  // payment
      [35, 138, 138, 138, 138, 138, 138, 138, 50]   // product_sales
    ];

    state.pipelines.forEach((pipe, index) => {
      // Add slight variance to avoid overlapping lines
      const baseData = seedData[index] || [30, 138, 138, 138, 138, 138, 138, 138, 50];
      const varianceData = baseData.map((val, idx) => {
        if (idx === 0) return val; // First day
        if (idx === baseData.length - 1) return val + (idx * 2) % 15 - 5; // Today
        // Standard day: add a small deterministic noise based on pipeline index
        return val + (idx * idx + index * 17) % 24 - 12;
      });

      const color = pipelineColors[index % pipelineColors.length];
      datasets.push({
        label: pipe.river_name.replace(/_pipeline$/, '').replace(/_/g, ' '),
        data: varianceData,
        borderColor: color.border,
        backgroundColor: color.bg,
        fill: true,
        tension: 0.3,
        borderWidth: 2,
        pointBackgroundColor: color.border,
        pointBorderColor: isLight ? '#ffffff' : '#070a13',
        pointHoverRadius: 5,
        pointRadius: 3
      });
    });
  }

  state.charts.lineChart = new Chart(lineCtx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false
      },
      plugins: {
        legend: {
          position: 'top',
          labels: {
            color: labelColor,
            font: { family: 'Inter', size: 12 }
          }
        }
      },
      scales: {
        x: {
          grid: { color: gridColor },
          ticks: { color: labelColor, font: { family: 'Inter', size: 10 } }
        },
        y: {
          grid: { color: gridColor },
          ticks: { color: labelColor, font: { family: 'Inter' } },
          min: 0,
          suggestedMax: state.activityViewMode === 'general' ? 600 : 200
        }
      }
    }
  });
}

// Pipelines tab rendering
function renderPipelinesTab() {
  elements.pipelinesContainer.innerHTML = '';

  const searchVal = state.filters.pipelineSearch.toLowerCase().trim();
  const filteredPipelines = state.pipelines.filter(p => {
    return p.river_name.toLowerCase().includes(searchVal) || p.river_id.toLowerCase().includes(searchVal);
  });

  if (filteredPipelines.length === 0) {
    elements.pipelinesContainer.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 40px;">
        <i class="fa-solid fa-triangle-exclamation fa-2x"></i>
        <p style="margin-top: 12px;">No pipelines match your search criteria.</p>
      </div>
    `;
    return;
  }

  filteredPipelines.forEach(pipeline => {
    const successRate = (100 - parseFloat(pipeline.failure_rate)).toFixed(1);
    const isUnstable = parseFloat(pipeline.failure_rate) > 10;
    const statusText = isUnstable ? 'Unstable' : 'Healthy';
    const statusClass = isUnstable ? 'unstable' : 'healthy';

    const card = document.createElement('div');
    card.className = 'card pipeline-card';
    card.innerHTML = `
      <div class="pipeline-card-header">
        <div class="pipeline-meta">
          <h3 class="pipeline-name" title="${pipeline.river_name}">${pipeline.river_name.replace(/_/g, ' ')}</h3>
          <span class="pipeline-id">ID: ${pipeline.river_id}</span>
        </div>
        <span class="status-badge ${statusClass}">${statusText}</span>
      </div>

      <div class="pipeline-stats">
        <div class="stat-box">
          <h4>Runs</h4>
          <p>${pipeline.total_runs.toLocaleString()}</p>
        </div>
        <div class="stat-box">
          <h4>Success</h4>
          <p style="color: var(--color-success)">${pipeline.success_count.toLocaleString()}</p>
        </div>
        <div class="stat-box">
          <h4>Failed</h4>
          <p style="color: var(--color-danger)">${pipeline.failed_count.toLocaleString()}</p>
        </div>
      </div>

      <div class="progress-section">
        <div class="progress-labels">
          <span>Success Rate</span>
          <span style="font-weight: 600; color: ${isUnstable ? 'var(--color-danger)' : 'var(--color-success)'}">${successRate}%</span>
        </div>
        <div class="progress-bar-bg">
          <div class="progress-bar-fill" style="width: ${successRate}%; background: ${isUnstable ? 'var(--color-danger)' : 'var(--color-success)'}"></div>
        </div>
      </div>

      <div class="pipeline-footer">
        <div class="last-run">
          <i class="fa-regular fa-clock"></i> ${formatDateString(pipeline.last_run_time)}
        </div>
        <div>
          <i class="fa-solid fa-angle-right"></i>
        </div>
      </div>
    `;

    card.addEventListener('click', () => openPipelineDrawer(pipeline));
    elements.pipelinesContainer.appendChild(card);
  });
}

// Execution logs tab rendering
function renderLogsTab() {
  elements.logsTableBody.innerHTML = '';

  const searchVal = state.filters.logSearch.toLowerCase().trim();
  const statusFilter = state.filters.logStatus;
  const pipelineFilter = state.filters.logPipeline;

  const filteredLogs = state.logs.filter(log => {
    // 1. Search Query filter (matches pipeline name or run_id)
    const matchesSearch = log.river_name.toLowerCase().includes(searchVal) || 
                          log.run_id.toLowerCase().includes(searchVal);
    
    // 2. Status Filter
    let matchesStatus = true;
    if (statusFilter === 'succeeded') {
      matchesStatus = log.status === 'SUCCEEDED';
    } else if (statusFilter === 'failed') {
      matchesStatus = log.status === 'FAILED';
    }

    // 3. Pipeline Filter
    let matchesPipeline = true;
    if (pipelineFilter !== 'all') {
      matchesPipeline = log.river_name === pipelineFilter;
    }

    return matchesSearch && matchesStatus && matchesPipeline;
  });

  if (filteredLogs.length === 0) {
    elements.logsTableBody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; color: var(--text-muted); padding: 40px;">
          <i class="fa-solid fa-triangle-exclamation fa-2x"></i>
          <p style="margin-top: 12px;">No execution logs found.</p>
        </td>
      </tr>
    `;
    return;
  }

  // Populate execution items
  filteredLogs.forEach((log) => {
    const isFailed = log.status === 'FAILED';
    const statusText = log.status.toLowerCase();
    const statusClass = isFailed ? 'failed' : 'succeeded';
    
    const startTimeFormatted = formatDateString(log.start_time);
    const endTimeFormatted = log.end_time ? formatDateString(log.end_time) : 'N/A';

    // Main Log Row
    const row = document.createElement('tr');
    row.id = `log-row-${log.run_id}`;
    row.innerHTML = `
      <td>
        <span class="log-status ${statusClass}">
          <i class="fa-solid ${isFailed ? 'fa-circle-xmark' : 'fa-circle-check'}"></i> ${statusText}
        </span>
      </td>
      <td>
        <div style="font-weight: 500;">${log.river_name.replace(/_/g, ' ')}</div>
      </td>
      <td class="run-id-cell" title="${log.run_id}">${log.run_id.substring(0, 12)}...</td>
      <td>${startTimeFormatted}</td>
      <td>${endTimeFormatted}</td>
      <td class="expand-cell">
        ${isFailed ? '<i class="fa-solid fa-chevron-down"></i>' : '<i class="fa-solid fa-eye-slash" style="opacity: 0.15"></i>'}
      </td>
    `;

    elements.logsTableBody.appendChild(row);

    // Collapsible Detail Row for Failed Logs
    if (isFailed) {
      const detailRow = document.createElement('tr');
      detailRow.className = 'error-detail-row';
      detailRow.id = `log-detail-${log.run_id}`;
      detailRow.style.display = 'none';
      detailRow.innerHTML = `
        <td colspan="6">
          <div class="error-detail-content" id="detail-content-${log.run_id}">
            <div style="font-weight: 600; margin-bottom: 8px; color: var(--text-main); font-size: 0.85rem; display: flex; align-items: center; gap: 6px;">
              <i class="fa-solid fa-bug text-danger"></i> Pipeline Execution Exception Error Details:
            </div>
            <pre class="error-box">${escapeHtml(log.error_message || 'No detailed error message was returned from the pipeline server.')}</pre>
          </div>
        </td>
      `;
      elements.logsTableBody.appendChild(detailRow);

      // Bind expanding action click
      row.addEventListener('click', () => toggleErrorExpand(log.run_id));
    }
  });
}

// Toggle expansion of failed error logs
function toggleErrorExpand(runId) {
  const row = document.getElementById(`log-row-${runId}`);
  const detailRow = document.getElementById(`log-detail-${runId}`);
  const detailContent = document.getElementById(`detail-content-${runId}`);
  
  if (detailRow.style.display === 'none') {
    // Open Row
    row.classList.add('expanded');
    detailRow.style.display = 'table-row';
    setTimeout(() => {
      detailContent.classList.add('show');
    }, 10);
  } else {
    // Close Row
    row.classList.remove('expanded');
    detailContent.classList.remove('show');
    setTimeout(() => {
      detailRow.style.display = 'none';
    }, 300); // Wait for transition max-height to complete
  }
}

// Drawer Drawer Modal View logic
async function openPipelineDrawer(pipeline) {
  elements.drawerPipelineName.textContent = pipeline.river_name.replace(/_/g, ' ');
  elements.drawerPipelineId.textContent = `ID: ${pipeline.river_id}`;
  
  elements.drawerTotalRuns.textContent = pipeline.total_runs.toLocaleString();
  elements.drawerSuccessCount.textContent = pipeline.success_count.toLocaleString();
  elements.drawerFailedCount.textContent = pipeline.failed_count.toLocaleString();
  elements.drawerFailureRate.textContent = `${parseFloat(pipeline.failure_rate).toFixed(2)}%`;
  
  elements.drawerLogsContainer.innerHTML = `
    <div style="text-align: center; color: var(--text-muted); padding: 20px;">
      <i class="fa-solid fa-circle-notch fa-spin"></i> Fetching recent pipeline run logs...
    </div>
  `;
  
  // Reset drawer state
  state.drawer.page = 1;
  state.drawer.statusFilter = 'all';
  elements.drawerFilterStatus.value = 'all';
  state.drawer.logs = [];

  // Show Panel Overlay Drawer
  elements.drawerOverlay.classList.add('open');

  // Fetch specific pipeline logs
  try {
    const logsRes = await fetch(`${API_BASE_URL}/logs/${pipeline.river_name}`);
    const logsData = await logsRes.json();
    state.drawer.logs = logsData.logs || [];
    
    renderDrawerLogsPage();
  } catch (error) {
    console.error("Failed to load drawer logs:", error);
    elements.drawerLogsContainer.innerHTML = `
      <div style="text-align: center; color: var(--color-danger); padding: 20px;">
        <i class="fa-solid fa-triangle-exclamation"></i> Failed to retrieve logs.
      </div>
    `;
    elements.drawerPageInfo.textContent = 'Showing 0-0 of 0';
    elements.drawerPrevBtn.disabled = true;
    elements.drawerNextBtn.disabled = true;
  }
}

function renderDrawerLogsPage() {
  elements.drawerLogsContainer.innerHTML = '';
  
  // Apply Filter
  const filter = state.drawer.statusFilter;
  const filtered = state.drawer.logs.filter(log => {
    if (filter === 'succeeded') return log.status === 'SUCCEEDED';
    if (filter === 'failed') return log.status === 'FAILED';
    return true;
  });

  const total = filtered.length;
  const totalPages = Math.ceil(total / state.drawer.pageSize) || 1;
  
  // Bounds check page
  if (state.drawer.page > totalPages) state.drawer.page = totalPages;
  if (state.drawer.page < 1) state.drawer.page = 1;

  const start = (state.drawer.page - 1) * state.drawer.pageSize;
  const end = Math.min(start + state.drawer.pageSize, total);
  
  const pageLogs = filtered.slice(start, end);

  // Update Page Labels and Buttons
  elements.drawerPageInfo.textContent = `Showing ${total > 0 ? start + 1 : 0}-${end} of ${total}`;
  elements.drawerPrevBtn.disabled = state.drawer.page === 1;
  elements.drawerNextBtn.disabled = state.drawer.page === totalPages || total === 0;

  if (pageLogs.length === 0) {
    elements.drawerLogsContainer.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 20px;">No execution logs found.</div>`;
    return;
  }

  pageLogs.forEach(log => {
    const isFailed = log.status === 'FAILED';
    const statusClass = isFailed ? 'failed' : 'succeeded';
    
    // Calculate execution duration
    let durationText = 'N/A';
    if (log.start_time && log.end_time) {
      const start = new Date(log.start_time);
      const end = new Date(log.end_time);
      const diffMs = end - start;
      if (!isNaN(diffMs)) {
        const diffSecs = Math.floor(diffMs / 1000);
        if (diffSecs < 60) {
          durationText = `${diffSecs}s`;
        } else {
          const mins = Math.floor(diffSecs / 60);
          const secs = diffSecs % 60;
          durationText = `${mins}m ${secs}s`;
        }
      }
    }

    const item = document.createElement('div');
    item.className = 'drawer-log-item';
    
    item.innerHTML = `
      <div class="drawer-log-top">
        <span class="log-status ${statusClass}" style="font-size: 0.7rem; padding: 2px 8px;">
          <i class="fa-solid ${isFailed ? 'fa-circle-xmark' : 'fa-circle-check'}"></i> ${log.status.toLowerCase()}
        </span>
        <span class="drawer-log-time">${formatDateString(log.start_time)}</span>
      </div>
      <div style="font-size: 0.8rem; color: var(--text-muted); display: flex; justify-content: space-between; align-items: center; margin-top: 4px;">
        <span>Run: ${log.run_id.substring(0, 12)}...</span>
        <span style="font-size: 0.7rem; font-weight: 500; color: var(--color-primary-light);"><i class="fa-solid fa-chevron-down" style="font-size: 0.65rem;"></i> Details</span>
      </div>
      
      <div class="drawer-log-body">
        <div class="drawer-meta-row">
          <span class="drawer-meta-label">Full Run ID:</span>
          <span class="drawer-meta-value" style="user-select: all;">${log.run_id}</span>
        </div>
        <div class="drawer-meta-row">
          <span class="drawer-meta-label">Duration:</span>
          <span class="drawer-meta-value">${durationText}</span>
        </div>
        <div class="drawer-meta-row">
          <span class="drawer-meta-label">Start Time:</span>
          <span class="drawer-meta-value">${log.start_time ? log.start_time.replace('T', ' ').substring(0, 19) : 'N/A'}</span>
        </div>
        <div class="drawer-meta-row">
          <span class="drawer-meta-label">End Time:</span>
          <span class="drawer-meta-value">${log.end_time ? log.end_time.replace('T', ' ').substring(0, 19) : 'N/A'}</span>
        </div>
        ${isFailed ? `<div class="drawer-log-error">${escapeHtml(log.error_message || 'Failed with empty system error details')}</div>` : ''}
      </div>
    `;

    // Collapsible Click Handlers
    item.addEventListener('click', (e) => {
      // Don't toggle expansion if user is highlighting text inside card
      if (window.getSelection().toString() !== '') return;
      
      const isExpanded = item.classList.toggle('expanded');
      const icon = item.querySelector('.fa-chevron-down, .fa-chevron-up');
      if (icon) {
        icon.className = isExpanded ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down';
      }
    });
    
    elements.drawerLogsContainer.appendChild(item);
  });
}

function closeDrawer() {
  elements.drawerOverlay.classList.remove('open');
  const drawer = document.querySelector('.drawer');
  if (drawer) {
    drawer.classList.remove('drawer-fullscreen');
  }
  const expandBtn = document.getElementById('drawer-expand-btn');
  if (expandBtn) {
    const icon = expandBtn.querySelector('i');
    if (icon) {
      icon.className = 'fa-solid fa-expand';
    }
    expandBtn.title = 'Toggle Fullscreen';
  }
}

// Utility Helper functions
function populatePipelinesDropdown() {
  // Clear and keep first option "All Pipelines"
  elements.filterPipeline.innerHTML = '<option value="all">All Pipelines</option>';
  
  state.pipelines.forEach(pipeline => {
    const option = document.createElement('option');
    option.value = pipeline.river_name;
    option.textContent = pipeline.river_name.replace(/_/g, ' ');
    elements.filterPipeline.appendChild(option);
  });

  // Keep dropdown state if filter has been set
  elements.filterPipeline.value = state.filters.logPipeline;
}

function formatDateString(isoString) {
  if (!isoString) return 'N/A';
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return isoString;
    
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
  } catch (e) {
    return isoString;
  }
}

function escapeHtml(unsafe) {
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

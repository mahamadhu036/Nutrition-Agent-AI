/* ============================================================
   NutriBot — Application JavaScript
   ============================================================ */

'use strict';

// ── State ──────────────────────────────────────────────────
const state = {
  familyMembers:   [],
  currentSection:  'chat',
  macroCanvas:     null,
  tdeeCalories:    null,
  tipsLoaded:      false,
};

// ── DOM Ready ──────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initChatInput();
  loadProfile();
  loadDailyTip();
  showSection('chat');

  // Theme toggle
  document.getElementById('themeToggle').addEventListener('click', toggleTheme);

  // Load nutrition tips when dashboard is first shown
  document.querySelectorAll('[onclick*="dashboard"]').forEach(el => {
    el.addEventListener('click', () => { if (!state.tipsLoaded) loadNutritionTips(); });
  });
});

// ── Section Navigation ─────────────────────────────────────
function showSection(name) {
  document.querySelectorAll('.app-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));

  const section = document.getElementById(`section-${name}`);
  if (section) section.classList.add('active');
  state.currentSection = name;

  // Update nav
  document.querySelectorAll(`.nav-link`).forEach(l => {
    if (l.getAttribute('onclick') && l.getAttribute('onclick').includes(name)) {
      l.classList.add('active');
    }
  });

  // Lazy-load per-section init
  if (name === 'dashboard' && !state.tipsLoaded) {
    loadNutritionTips();
    drawMacroChart(50, 25, 25); // Default macros
  }
  if (name === 'family' && state.familyMembers.length === 0) {
    renderFamilyMembers();
  }

  // Close mobile nav
  const navCollapse = document.getElementById('navMenu');
  if (navCollapse && navCollapse.classList.contains('show')) {
    const bsCollapse = bootstrap.Collapse.getInstance(navCollapse);
    if (bsCollapse) bsCollapse.hide();
  }
}

// ── Theme ──────────────────────────────────────────────────
function initTheme() {
  const saved = localStorage.getItem('nutribot-theme') || 'light';
  applyTheme(saved);
}
function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
}
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('nutribot-theme', theme);
  const btn = document.getElementById('themeToggle');
  if (btn) {
    btn.innerHTML = theme === 'dark'
      ? '<i class="bi bi-sun-fill"></i><span>Light Mode</span>'
      : '<i class="bi bi-moon-stars-fill"></i><span>Dark Mode</span>';
  }
  // Redraw macro chart if visible
  if (state.macroCanvas && state.currentSection === 'dashboard') {
    setTimeout(() => drawMacroChart(50, 25, 25), 50);
  }
}

// ── Chat: Input Handling ───────────────────────────────────
function initChatInput() {
  const input = document.getElementById('userInput');
  if (!input) return;

  // Auto-resize textarea
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
  });

  // Enter to send, Shift+Enter for newline
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });
}

// ── Chat: Send Message ─────────────────────────────────────
async function sendMessage() {
  const input   = document.getElementById('userInput');
  const sendBtn = document.getElementById('sendBtn');
  const message = input.value.trim();
  if (!message) return;

  // Append user message
  appendMessage('user', message);
  input.value = '';
  input.style.height = 'auto';
  sendBtn.disabled = true;

  // Show typing
  const typing = document.getElementById('typingIndicator');
  typing.classList.remove('d-none');
  scrollToBottom();

  try {
    const res  = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });
    const data = await res.json();
    typing.classList.add('d-none');
    appendMessage('bot', data.response || data.error || 'Sorry, I encountered an error.', data.timestamp);
  } catch (err) {
    typing.classList.add('d-none');
    appendMessage('bot', '❌ Network error. Please check your connection and try again.');
  } finally {
    sendBtn.disabled = false;
    input.focus();
    scrollToBottom();
  }
}

function sendQuick(text) {
  const input = document.getElementById('userInput');
  input.value = text;
  showSection('chat');
  setTimeout(() => sendMessage(), 100);
}

// ── Chat: Render Messages ──────────────────────────────────
function appendMessage(role, text, time) {
  const container = document.getElementById('chatMessages');
  const isBot     = role === 'bot';
  const timeStr   = time || new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  const div = document.createElement('div');
  div.className = `message ${isBot ? 'bot-message' : 'user-message'}`;

  div.innerHTML = `
    <div class="message-avatar">${isBot ? '🥗' : '👤'}</div>
    <div class="message-content">
      <div class="message-bubble">${isBot ? renderMarkdown(text) : escapeHtml(text)}</div>
      <div class="message-time">${timeStr}</div>
    </div>
  `;
  container.appendChild(div);
  scrollToBottom();
}

function scrollToBottom() {
  const c = document.getElementById('chatMessages');
  if (c) c.scrollTop = c.scrollHeight;
}

async function clearChat() {
  if (!confirm('Clear all chat history?')) return;
  await fetch('/api/clear-history', { method: 'POST' });
  const c = document.getElementById('chatMessages');
  c.innerHTML = '';
  appendMessage('bot', '👋 Chat cleared! Ask me anything about nutrition, meal plans, or healthy eating. 😊');
}

// ── Markdown Renderer (lightweight) ───────────────────────
function renderMarkdown(text) {
  if (!text) return '';
  let html = escapeHtml(text);

  // Headers
  html = html.replace(/^### (.+)$/gm,  '<h3>$1</h3>');
  html = html.replace(/^## (.+)$/gm,   '<h2>$1</h2>');
  html = html.replace(/^# (.+)$/gm,    '<h1>$1</h1>');

  // Bold & italic
  html = html.replace(/\*\*\*(.+?)\*\*\*/g,  '<strong><em>$1</em></strong>');
  html = html.replace(/\*\*(.+?)\*\*/g,       '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g,           '<em>$1</em>');
  html = html.replace(/__(.+?)__/g,           '<strong>$1</strong>');
  html = html.replace(/_(.+?)_/g,             '<em>$1</em>');

  // Code
  html = html.replace(/`(.+?)`/g, '<code>$1</code>');

  // Horizontal rule
  html = html.replace(/^---$/gm, '<hr/>');

  // Tables (basic)
  html = html.replace(/\|(.+)\|\n\|[-| :]+\|\n((?:\|.+\|\n?)+)/gm, (match, header, rows) => {
    const ths = header.split('|').filter(c => c.trim()).map(c => `<th>${c.trim()}</th>`).join('');
    const trs = rows.trim().split('\n').map(row => {
      const tds = row.split('|').filter(c => c.trim()).map(c => `<td>${c.trim()}</td>`).join('');
      return `<tr>${tds}</tr>`;
    }).join('');
    return `<table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
  });

  // Blockquote
  html = html.replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');

  // Lists — unordered
  html = html.replace(/^(\s*)[*\-+] (.+)$/gm, '$1<li>$2</li>');
  html = html.replace(/(<li>.*<\/li>\n?)+/g, m => `<ul>${m}</ul>`);

  // Ordered lists
  html = html.replace(/^\d+\. (.+)$/gm, '<li>$1</li>');
  // (already wrapped above pattern handles both)

  // Line breaks → paragraphs
  const paragraphs = html.split(/\n\n+/);
  html = paragraphs.map(p => {
    const trimmed = p.trim();
    if (!trimmed) return '';
    if (/^<(h[1-6]|ul|ol|li|table|blockquote|hr)/.test(trimmed)) return trimmed;
    return `<p>${trimmed.replace(/\n/g, '<br/>')}</p>`;
  }).join('\n');

  return html;
}

function escapeHtml(text) {
  const map = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":"&#39;" };
  return String(text).replace(/[&<>"']/g, c => map[c]);
}

// ── Profile ────────────────────────────────────────────────
async function loadProfile() {
  try {
    const res  = await fetch('/api/profile');
    const data = await res.json();
    if (data && Object.keys(data).length > 0) {
      populateProfileForm(data);
    }
  } catch (_) {}
}

function populateProfileForm(p) {
  setVal('profName',       p.name);
  setVal('profAge',        p.age);
  setVal('profWeight',     p.weight);
  setVal('profHeight',     p.height);
  setVal('profAllergies',  p.allergies);
  setVal('profConditions', p.conditions);
  trySetSelect('profGender',   p.gender);
  trySetSelect('profActivity', p.activity);
  trySetSelect('profGoal',     p.goal);
  trySetSelect('profDietType', p.diet_type);
}

async function saveProfile() {
  const profile = {
    name:       getVal('profName'),
    age:        getVal('profAge'),
    gender:     getVal('profGender'),
    weight:     getVal('profWeight'),
    height:     getVal('profHeight'),
    activity:   getVal('profActivity'),
    goal:       getVal('profGoal'),
    diet_type:  getVal('profDietType'),
    allergies:  getVal('profAllergies'),
    conditions: getVal('profConditions'),
  };

  try {
    const res  = await fetch('/api/profile', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(profile),
    });
    const data = await res.json();

    // Close modal
    bootstrap.Modal.getInstance(document.getElementById('profileModal'))?.hide();
    showToast('✅ Profile saved! NutriBot will now give personalized advice.', 'success');

    // Update dashboard stats if weight/height available
    if (profile.weight && profile.height) {
      updateDashboardFromProfile(profile);
    }
  } catch (err) {
    showToast('❌ Failed to save profile.', 'danger');
  }
}

function updateDashboardFromProfile(profile) {
  // Auto-fill TDEE fields
  setVal('tdeeWeight', profile.weight);
  setVal('tdeeHeight', profile.height);
  setVal('tdeeAge',    profile.age);
  trySetSelect('tdeeGender', profile.gender?.toLowerCase());
  // Auto-fill BMI fields
  setVal('bmiWeight', profile.weight);
  setVal('bmiHeight', profile.height);
}

// ── TDEE Calculator ────────────────────────────────────────
function calculateTDEE() {
  const weight   = parseFloat(getVal('tdeeWeight'));
  const height   = parseFloat(getVal('tdeeHeight'));
  const age      = parseFloat(getVal('tdeeAge'));
  const gender   = getVal('tdeeGender');
  const activity = parseFloat(getVal('tdeeActivity'));

  if (!weight || !height || !age) {
    showToast('⚠️ Please enter weight, height, and age.', 'warning');
    return;
  }

  // Mifflin-St Jeor Equation
  let bmr;
  if (gender === 'male') {
    bmr = 10 * weight + 6.25 * height - 5 * age + 5;
  } else {
    bmr = 10 * weight + 6.25 * height - 5 * age - 161;
  }
  const tdee = Math.round(bmr * activity);
  state.tdeeCalories = tdee;

  // Macros: 50% carbs, 25% protein, 25% fat
  const carbsKcal  = tdee * 0.50;
  const proteinKcal= tdee * 0.25;
  const fatKcal    = tdee * 0.25;
  const carbs  = Math.round(carbsKcal  / 4);
  const protein= Math.round(proteinKcal/ 4);
  const fat    = Math.round(fatKcal    / 9);

  // Goals
  const lossKcal    = tdee - 500;
  const gainKcal    = tdee + 300;

  const resultDiv = document.getElementById('tdeeResult');
  resultDiv.classList.remove('d-none');
  resultDiv.innerHTML = `
    <div style="text-align:center;margin-bottom:10px">
      <div style="font-size:0.78rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.5px">Your Daily Maintenance Calories</div>
      <div class="tdee-number">${tdee.toLocaleString()} <span style="font-size:1.2rem">kcal</span></div>
    </div>
    <div class="tdee-breakdown">
      <div><strong>${carbs}g</strong><br/>Carbs</div>
      <div><strong>${protein}g</strong><br/>Protein</div>
      <div><strong>${fat}g</strong><br/>Fats</div>
      <div><strong>${Math.round(bmr)} kcal</strong><br/>BMR</div>
    </div>
    <div style="margin-top:12px;font-size:0.8rem;color:var(--text-muted)">
      <div>🔴 Weight Loss: ~<strong>${lossKcal.toLocaleString()} kcal</strong>/day (−500 kcal)</div>
      <div>🟢 Weight Gain: ~<strong>${gainKcal.toLocaleString()} kcal</strong>/day (+300 kcal)</div>
    </div>
  `;

  // Update stat cards
  document.getElementById('dashCalories').textContent = tdee.toLocaleString();
  document.getElementById('dashProtein').textContent  = protein;
  document.getElementById('dashCarbs').textContent    = carbs;
  document.getElementById('dashFats').textContent     = fat;

  // Update macros pie
  const carbPct  = Math.round((carbsKcal  / tdee) * 100);
  const protPct  = Math.round((proteinKcal / tdee) * 100);
  const fatPct   = Math.round((fatKcal     / tdee) * 100);
  drawMacroChart(carbPct, protPct, fatPct, carbs, protein, fat);

  // Auto-fill meal plan calories
  setVal('planCalories', tdee);
}

// ── Macro Pie Chart (vanilla canvas) ──────────────────────
function drawMacroChart(carbPct, protPct, fatPct, carbsG, protG, fatG) {
  const canvas = document.getElementById('macroChart');
  if (!canvas) return;
  const ctx  = canvas.getContext('2d');
  const cx   = canvas.width / 2;
  const cy   = canvas.height / 2;
  const r    = Math.min(cx, cy) - 12;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const slices = [
    { pct: carbPct, color: '#f59e0b', label: `Carbs ${carbPct}%`, grams: carbsG ? `${carbsG}g` : '' },
    { pct: protPct, color: '#22c55e', label: `Protein ${protPct}%`, grams: protG ? `${protG}g` : '' },
    { pct: fatPct,  color: '#ef4444', label: `Fats ${fatPct}%`,    grams: fatG  ? `${fatG}g`  : '' },
  ];

  let startAngle = -Math.PI / 2;
  slices.forEach(s => {
    const angle = (s.pct / 100) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, startAngle, startAngle + angle);
    ctx.closePath();
    ctx.fillStyle = s.color;
    ctx.fill();
    // Gap
    ctx.strokeStyle = document.documentElement.getAttribute('data-theme') === 'dark' ? '#1e293b' : '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    startAngle += angle;
  });

  // Center hole
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
  ctx.fillStyle = document.documentElement.getAttribute('data-theme') === 'dark' ? '#1e293b' : '#ffffff';
  ctx.fill();

  // Center text
  ctx.fillStyle = document.documentElement.getAttribute('data-theme') === 'dark' ? '#f1f5f9' : '#1a202c';
  ctx.font = 'bold 13px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Macros', cx, cy - 7);
  ctx.font = '11px Inter, sans-serif';
  ctx.fillStyle = '#64748b';
  ctx.fillText('Distribution', cx, cy + 9);

  // Legend
  const legend = document.getElementById('macroLegend');
  if (legend) {
    legend.innerHTML = slices.map(s => `
      <div class="legend-item">
        <div class="legend-dot" style="background:${s.color}"></div>
        <span>${s.label}${s.grams ? ` · ${s.grams}` : ''}</span>
      </div>
    `).join('');
  }
}

// ── BMI Calculator ─────────────────────────────────────────
async function calculateBMI() {
  const weight = getVal('bmiWeight');
  const height = getVal('bmiHeight');

  if (!weight || !height) {
    showToast('⚠️ Please enter both weight and height.', 'warning');
    return;
  }

  try {
    const res  = await fetch('/api/bmi', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ weight, height }),
    });
    const data = await res.json();
    if (data.error) { showToast('❌ ' + data.error, 'danger'); return; }

    renderBMIResult(data);
    positionBMINeedle(data.bmi);
  } catch (err) {
    showToast('❌ Failed to calculate BMI.', 'danger');
  }
}

function renderBMIResult(data) {
  const placeholder = document.getElementById('bmiPlaceholder');
  const result      = document.getElementById('bmiResult');
  if (placeholder) placeholder.classList.add('d-none');
  result.classList.remove('d-none');
  result.classList.add('fade-in');

  document.getElementById('bmiDisplay').innerHTML = `
    <div class="bmi-value-big" style="color:${data.color}">${data.bmi}</div>
    <div class="bmi-category-badge" style="background:${data.color}">${data.icon} ${data.category}</div>
    <div class="bmi-detail">
      <p>${data.advice}</p>
      <p><strong>📊 Calorie guidance:</strong> ${data.calories}</p>
      <div class="ideal-weight-range">
        <strong>🎯 Ideal weight range for your height:</strong> ${data.ideal_min} – ${data.ideal_max} kg (BMI 18.5–22.9)
      </div>
      <div style="margin-top:14px">
        <strong>🥗 Recommended foods:</strong>
        <ul style="margin-top:6px">
          ${data.foods.map(f => `<li>${f}</li>`).join('')}
        </ul>
      </div>
    </div>
  `;
}

function positionBMINeedle(bmi) {
  const container = document.getElementById('bmiNeedle');
  const needle    = document.getElementById('bmiNeedleBar');
  if (!container || !needle) return;
  container.style.display = 'block';

  // Map BMI 10-40 → 0-100%
  const pct = Math.min(100, Math.max(0, ((bmi - 10) / 30) * 100));
  needle.style.left = pct + '%';
}

// ── Meal Plan ──────────────────────────────────────────────
async function generateMealPlan() {
  const calories  = getVal('planCalories') || '2000';
  const dietType  = getVal('planDietType');
  const goal      = getVal('planGoal');
  const cuisine   = getVal('planCuisine');
  const btn       = document.getElementById('mealPlanBtn');
  const output    = document.getElementById('mealPlanOutput');

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Generating...';
  output.innerHTML = `<div class="loading-overlay"><div class="spinner-border"></div><span>NutriBot is creating your personalized meal plan using IBM Watsonx.ai Granite...</span></div>`;

  try {
    const res  = await fetch('/api/meal-plan', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ calories, diet_type: dietType, goal, cuisine }),
    });
    const data = await res.json();

    if (data.error) {
      output.innerHTML = `<div class="alert alert-danger m-3">${escapeHtml(data.error)}</div>`;
    } else {
      output.innerHTML = `<div class="rendered-content fade-in">${renderMarkdown(data.meal_plan)}</div>`;
    }
  } catch (err) {
    output.innerHTML = `<div class="alert alert-danger m-3">❌ Network error. Please try again.</div>`;
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="bi bi-magic me-2"></i>Generate Meal Plan';
  }
}

// ── Family Planner ─────────────────────────────────────────
function addFamilyMember() {
  const name      = getVal('memberName').trim();
  const age       = getVal('memberAge').trim();
  const gender    = getVal('memberGender');
  const condition = getVal('memberCondition').trim();

  if (!name || !age) {
    showToast('⚠️ Please enter member name and age.', 'warning');
    return;
  }

  state.familyMembers.push({ name, age, gender, condition: condition || 'healthy' });
  renderFamilyMembers();

  // Clear fields
  setVal('memberName', '');
  setVal('memberAge',  '');
  setVal('memberCondition', '');
}

function removeFamilyMember(index) {
  state.familyMembers.splice(index, 1);
  renderFamilyMembers();
}

function renderFamilyMembers() {
  const list = document.getElementById('familyMembersList');
  if (state.familyMembers.length === 0) {
    list.innerHTML = '<div class="text-muted text-center py-2" style="font-size:0.83rem">No members added yet</div>';
    return;
  }
  list.innerHTML = state.familyMembers.map((m, i) => `
    <div class="family-member-card">
      <div>
        <div class="member-info">${escapeHtml(m.name)}</div>
        <div class="member-meta">${m.age}y · ${m.gender}${m.condition !== 'healthy' ? ' · ' + escapeHtml(m.condition) : ''}</div>
      </div>
      <button class="remove-member" onclick="removeFamilyMember(${i})" title="Remove">
        <i class="bi bi-x-circle-fill"></i>
      </button>
    </div>
  `).join('');
}

async function generateFamilyPlan() {
  if (state.familyMembers.length === 0) {
    showToast('⚠️ Please add at least one family member.', 'warning');
    return;
  }

  const btn    = document.getElementById('familyPlanBtn');
  const output = document.getElementById('familyPlanOutput');

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Generating...';
  output.innerHTML = `<div class="loading-overlay"><div class="spinner-border"></div><span>Creating personalized plan for ${state.familyMembers.length} family member(s)...</span></div>`;

  try {
    const res  = await fetch('/api/family-plan', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ members: state.familyMembers }),
    });
    const data = await res.json();

    if (data.error) {
      output.innerHTML = `<div class="alert alert-danger m-3">${escapeHtml(data.error)}</div>`;
    } else {
      output.innerHTML = `<div class="rendered-content fade-in">${renderMarkdown(data.family_plan)}</div>`;
    }
  } catch (err) {
    output.innerHTML = `<div class="alert alert-danger m-3">❌ Network error. Please try again.</div>`;
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="bi bi-magic me-2"></i>Generate Family Plan';
  }
}

// ── Nutrition Tips ─────────────────────────────────────────
async function loadNutritionTips() {
  try {
    const res  = await fetch('/api/nutrition-tips');
    const tips = await res.json();
    const grid = document.getElementById('nutritionTipsGrid');
    if (!grid) return;
    grid.innerHTML = tips.map(t => `
      <div class="col-sm-6 col-xl-4">
        <div class="tip-card">
          <div class="tip-icon">${t.icon}</div>
          <div class="tip-text">${escapeHtml(t.tip)}</div>
        </div>
      </div>
    `).join('');
    state.tipsLoaded = true;
  } catch (_) {}
}

async function loadDailyTip() {
  try {
    const res  = await fetch('/api/nutrition-tips');
    const tips = await res.json();
    const tip  = tips[Math.floor(Math.random() * tips.length)];
    const el   = document.getElementById('dailyTip');
    if (el && tip) el.textContent = `${tip.icon} ${tip.tip}`;
  } catch (_) {}
}

// ── Toast Notifications ────────────────────────────────────
function showToast(message, type = 'success') {
  const toast   = document.getElementById('appToast');
  const msgEl   = document.getElementById('toastMessage');
  if (!toast || !msgEl) return;

  msgEl.textContent = message;

  const colorMap = { success: '#22c55e', danger: '#ef4444', warning: '#f59e0b', info: '#3b82f6' };
  toast.style.borderLeft = `4px solid ${colorMap[type] || colorMap.info}`;

  const bsToast = new bootstrap.Toast(toast, { delay: 3500 });
  bsToast.show();
}

// ── Utilities ──────────────────────────────────────────────
function getVal(id) {
  const el = document.getElementById(id);
  return el ? el.value : '';
}
function setVal(id, value) {
  const el = document.getElementById(id);
  if (el && value !== undefined && value !== null) el.value = value;
}
function trySetSelect(id, value) {
  if (!value) return;
  const el = document.getElementById(id);
  if (!el) return;
  const options = Array.from(el.options).map(o => o.value.toLowerCase());
  const idx     = options.findIndex(o => o === value.toLowerCase() || value.toLowerCase().includes(o));
  if (idx >= 0) el.selectedIndex = idx;
}

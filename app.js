const $ = (id) => document.getElementById(id);

const STORAGE = 'sloth-path:v1';

function pad2(n){ return String(n).padStart(2,'0'); }
function todayKey(){
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
}
function ydayKey(){
  const d = new Date();
  d.setDate(d.getDate()-1);
  return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
}

const defaultState = {
  habits: [], // {id,name}
  today: { date: null, picked: [], done: {} },
  history: [], // [{date, completedCount}]
  streak: { count: 0, lastDate: null }
};

function load(){
  try{
    const raw = localStorage.getItem(STORAGE);
    if(!raw) return structuredClone(defaultState);
    const j = JSON.parse(raw);
    return {
      ...structuredClone(defaultState),
      ...j,
      today: { ...defaultState.today, ...(j.today||{}) },
      streak: { ...defaultState.streak, ...(j.streak||{}) },
    };
  } catch { return structuredClone(defaultState); }
}

let state = load();

function save(){ localStorage.setItem(STORAGE, JSON.stringify(state)); }

function ensureToday(){
  const tk = todayKey();
  if(state.today.date !== tk){
    state.today = { date: tk, picked: [], done: {} };
    save();
  }
}

function uid(){ return Math.random().toString(16).slice(2) + Date.now().toString(16); }

function canPickMore(){ return state.today.picked.length < 3; }

function addHabit(name){
  const clean = name.trim();
  if(!clean) return;
  if(state.habits.some(h => h.name.toLowerCase() === clean.toLowerCase())) return;
  state.habits.unshift({ id: uid(), name: clean });
  save();
}

function togglePick(id){
  const i = state.today.picked.indexOf(id);
  if(i >= 0){
    state.today.picked.splice(i,1);
    delete state.today.done[id];
  } else {
    if(!canPickMore()) return;
    state.today.picked.push(id);
  }
  save();
}

function toggleDone(id){
  if(!state.today.picked.includes(id)) return;
  state.today.done[id] = !state.today.done[id];
  save();
}

function completeDayIfReady(){
  const picked = state.today.picked;
  if(picked.length === 0) return false;
  const doneCount = picked.filter(id => state.today.done[id]).length;
  if(doneCount !== picked.length) return false;

  const date = state.today.date;
  // avoid duplicates
  if(!state.history.some(h => h.date === date)){
    state.history.push({ date, completedCount: doneCount });
  }

  // streak logic
  if(state.streak.lastDate === date){
    // already counted
  } else if(state.streak.lastDate === ydayKey()){
    state.streak.count += 1;
    state.streak.lastDate = date;
  } else {
    state.streak.count = 1;
    state.streak.lastDate = date;
  }

  // new blank day (but keep habits)
  state.today = { date, picked: picked.slice(), done: { ...state.today.done } };
  save();
  return true;
}

function resetToday(){
  state.today.picked = [];
  state.today.done = {};
  save();
}

function clearAll(){
  localStorage.removeItem(STORAGE);
  state = structuredClone(defaultState);
}

function render(){
  ensureToday();

  $('streak').textContent = String(state.streak.count || 0);
  $('daysCompleted').textContent = String(state.history.length);

  const list = $('habitList');
  list.innerHTML = '';

  if(state.habits.length === 0){
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.textContent = 'Add a habit above to start.';
    list.appendChild(empty);
  }

  for(const h of state.habits){
    const picked = state.today.picked.includes(h.id);
    const done = !!state.today.done[h.id];

    const row = document.createElement('div');
    row.className = 'habit';

    const left = document.createElement('div');
    left.className = 'left';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'chk';
    cb.checked = picked;
    cb.addEventListener('change', () => { togglePick(h.id); render(); });

    const txt = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = h.name;
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = picked ? (done ? 'Done today' : 'Picked for today') : (canPickMore() ? 'Not picked' : 'Limit reached');
    txt.appendChild(name);
    txt.appendChild(meta);

    left.appendChild(cb);
    left.appendChild(txt);

    const right = document.createElement('div');
    right.className = 'right';

    const btnDone = document.createElement('button');
    btnDone.className = 'btn ghost';
    btnDone.type = 'button';
    btnDone.textContent = done ? 'Undo' : 'Done';
    btnDone.disabled = !picked;
    btnDone.addEventListener('click', () => {
      toggleDone(h.id);
      const completed = completeDayIfReady();
      render();
      if(completed){
        drawTrail();
      }
    });

    right.appendChild(btnDone);

    row.appendChild(left);
    row.appendChild(right);
    list.appendChild(row);
  }

  drawTrail();
}

function drawTrail(){
  const c = $('trail');
  const ctx = c.getContext('2d');
  const w = c.width, h = c.height;
  ctx.clearRect(0,0,w,h);

  // bg
  const g = ctx.createLinearGradient(0,0,0,h);
  g.addColorStop(0, 'rgba(123,211,137,0.15)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0,0,w,h);

  // path
  const steps = Math.max(1, state.history.length);
  const maxSteps = 30;
  const shown = state.history.slice(-maxSteps);

  const startX = 60;
  const endX = w - 60;
  const dx = (endX - startX) / Math.max(1, maxSteps-1);

  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(233,244,238,0.20)';
  ctx.beginPath();
  ctx.moveTo(startX, h*0.62);
  ctx.lineTo(endX, h*0.62);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(123,211,137,0.85)';
  ctx.beginPath();
  ctx.moveTo(startX, h*0.62);
  const prog = shown.length;
  ctx.lineTo(startX + dx*(prog-1), h*0.62);
  ctx.stroke();

  // stepping stones
  for(let i=0;i<maxSteps;i++){
    const x = startX + dx*i;
    const completed = i < shown.length;
    ctx.fillStyle = completed ? 'rgba(123,211,137,0.95)' : 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.arc(x, h*0.62, 10, 0, Math.PI*2);
    ctx.fill();
  }

  // sloth
  const slothX = startX + dx*(shown.length-1);
  ctx.save();
  ctx.translate(slothX, h*0.62 - 36);
  ctx.scale(1.2,1.2);
  drawSloth(ctx);
  ctx.restore();

  // label
  ctx.fillStyle = 'rgba(233,244,238,0.85)';
  ctx.font = '600 18px system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
  ctx.fillText(`Streak: ${state.streak.count || 0} day(s)`, 24, 34);
}

function drawSloth(ctx){
  ctx.fillStyle = 'rgba(123,211,137,0.95)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 20, 18, 0, 0, Math.PI*2);
  ctx.fill();
  ctx.fillStyle = 'rgba(7,17,13,0.9)';
  ctx.beginPath();
  ctx.ellipse(-6, -2, 4, 5, 0, 0, Math.PI*2);
  ctx.ellipse(6, -2, 4, 5, 0, 0, Math.PI*2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(7,17,13,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 6, 7, 0.1*Math.PI, 0.9*Math.PI);
  ctx.stroke();
}

function drawShareCard(){
  const canvas = $('share');
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;

  const g1 = ctx.createRadialGradient(w*0.2,h*0.25, 40, w*0.2,h*0.25, w*0.9);
  g1.addColorStop(0, 'rgba(123,211,137,0.28)');
  g1.addColorStop(1, 'rgba(7,17,13,1)');
  ctx.fillStyle = g1;
  ctx.fillRect(0,0,w,h);

  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  roundRect(ctx, 70, 70, w-140, h-140, 26);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#e9f4ee';
  ctx.font = '800 60px system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
  ctx.fillText('Sloth Path', 120, 160);

  ctx.fillStyle = 'rgba(233,244,238,0.82)';
  ctx.font = '500 34px var(--mono), ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
  ctx.fillText(`Streak: ${state.streak.count || 0} day(s)`, 120, 240);
  ctx.fillText(`Days completed: ${state.history.length}`, 120, 300);

  const picked = state.today.picked.map(id => state.habits.find(h=>h.id===id)?.name).filter(Boolean);
  ctx.font = '500 30px system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
  ctx.fillStyle = 'rgba(233,244,238,0.78)';
  ctx.fillText('Today:', 120, 370);

  let y = 420;
  for(const name of picked.slice(0,3)){
    const done = Object.entries(state.today.done).some(([id,v]) => v && (state.habits.find(h=>h.id===id)?.name===name));
    ctx.fillStyle = done ? 'rgba(123,211,137,0.95)' : 'rgba(233,244,238,0.75)';
    ctx.fillText(`• ${name}`, 150, y);
    y += 44;
  }

  ctx.fillStyle = 'rgba(106,167,255,0.92)';
  ctx.font = '500 24px system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
  ctx.fillText('owleggsbot.github.io/sloth-path', 120, h-120);
}

function roundRect(ctx, x, y, w, h, r){
  const rr = Math.min(r, w/2, h/2);
  ctx.beginPath();
  ctx.moveTo(x+rr, y);
  ctx.arcTo(x+w, y, x+w, y+h, rr);
  ctx.arcTo(x+w, y+h, x, y+h, rr);
  ctx.arcTo(x, y+h, x, y, rr);
  ctx.arcTo(x, y, x+w, y, rr);
  ctx.closePath();
}

function openShare(){
  drawShareCard();
  const d = $('shareDialog');
  if(typeof d.showModal === 'function') d.showModal();
}

$('btnAdd').addEventListener('click', () => {
  addHabit($('newHabit').value);
  $('newHabit').value = '';
  render();
});
$('newHabit').addEventListener('keydown', (e) => {
  if(e.key === 'Enter'){ e.preventDefault(); $('btnAdd').click(); }
});
$('btnResetDay').addEventListener('click', () => { resetToday(); render(); });
$('btnClearAll').addEventListener('click', () => {
  if(confirm('Clear all Sloth Path data on this device?')){ clearAll(); render(); }
});
$('btnShare').addEventListener('click', openShare);

document.addEventListener('keydown', (e) => {
  if(e.target && ['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return;
  if(e.key && e.key.toLowerCase() === 's'){ openShare(); }
});

render();

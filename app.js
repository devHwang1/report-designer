/**
 * Amaranth 10 – AI Report Designer  |  app.js
 * Python/Tkinter → HTML5 Canvas + Vanilla JS 완전 이식
 */

// ── State ──────────────────────────────────────────────
const state = {
  img: null,           // HTMLImageElement
  points: [],          // [{no, x, y, color, note}]
  selectedNo: null,
  dragging: null,      // index in points[]
  dragOffsetX: 0,
  dragOffsetY: 0,
  markerColor: 'red',
};

// ── DOM refs ────────────────────────────────────────────
const canvas = document.getElementById('mainCanvas');
const ctx = canvas.getContext('2d');
const fileInput = document.getElementById('fileInput');
const markerRadiusInput = document.getElementById('markerRadius');
const radiusVal = document.getElementById('radiusVal');
const startNoInput = document.getElementById('startNo');
const noteInput = document.getElementById('noteInput');
const isFixedText = document.getElementById('isFixedText');
const applyBtn = document.getElementById('applyBtn');
const undoBtn = document.getElementById('undoBtn');
const resetBtn = document.getElementById('resetBtn');
const exportBtn = document.getElementById('exportBtn');
const aiWikiBtn = document.getElementById('aiWikiBtn');
const tableBody = document.getElementById('markerTableBody');
const canvasEmpty = document.getElementById('canvasEmpty');
const toast = document.getElementById('toast');

// Modal refs
const exportModal = document.getElementById('exportModal');
const fileCodeInput = document.getElementById('fileCodeInput');
const menuCodeInput = document.getElementById('menuCodeInput');
const menuNameInput = document.getElementById('menuNameInput');
const authorInput = document.getElementById('authorInput');
const wikiUrlInput = document.getElementById('wikiUrlInput');
const cancelExportBtn = document.getElementById('cancelExportBtn');
const confirmExportBtn = document.getElementById('confirmExportBtn');

// ── Helpers ─────────────────────────────────────────────
const getRadius = () => parseInt(markerRadiusInput.value, 10);
const getStartNo = () => parseInt(startNoInput.value, 10);
const setStartNo = (n) => { startNoInput.value = n; };

function showToast(msg, duration = 2200) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toast.classList.remove('show'), duration);
}

// color map for canvas (CSS color names → consistent hex)
const COLOR_MAP = {
  red: '#e53935',
  blue: '#1e88e5',
  green: '#43a047',
  purple: '#8e24aa',
  black: '#212121',
};

function cssColor(c) {
  return COLOR_MAP[c] || c;
}

// ── Color Swatches ──────────────────────────────────────
document.getElementById('colorSwatches').addEventListener('click', (e) => {
  const sw = e.target.closest('.swatch');
  if (!sw) return;
  document.querySelectorAll('.swatch').forEach(s => s.classList.remove('active'));
  sw.classList.add('active');
  state.markerColor = sw.dataset.color;
});

// ── Slider ──────────────────────────────────────────────
markerRadiusInput.addEventListener('input', () => {
  radiusVal.textContent = markerRadiusInput.value;
  redraw();
});

// ── File open ───────────────────────────────────────────
function loadImageFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      state.img = img;
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.classList.add('loaded');    // show canvas, hide blank box
      canvasEmpty.classList.add('hidden');
      state.points = [];
      setStartNo(1);
      updateTable();
      redraw();
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

fileInput.addEventListener('change', (e) => loadImageFile(e.target.files[0]));

// Empty state "이미지 선택" button
document.querySelectorAll('.file-trigger').forEach(input => {
  input.addEventListener('change', (e) => loadImageFile(e.target.files[0]));
});

// Drag & Drop onto canvas panel
const canvasPanel = document.getElementById('canvasPanel');
canvasPanel.addEventListener('dragover', (e) => { e.preventDefault(); canvasPanel.style.outline = '2px dashed #4a62ff'; });
canvasPanel.addEventListener('dragleave', () => { canvasPanel.style.outline = ''; });
canvasPanel.addEventListener('drop', (e) => {
  e.preventDefault();
  canvasPanel.style.outline = '';
  const file = e.dataTransfer.files[0];
  if (file && file.type.startsWith('image/')) loadImageFile(file);
});

// ── Redraw ──────────────────────────────────────────────
function redraw() {
  if (!state.img) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(state.img, 0, 0);

  const r = getRadius();
  const fontSize = Math.max(8, Math.round(r * 0.9));

  state.points.forEach(pt => {
    const col = cssColor(pt.color);

    // Circle
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Number
    ctx.font = `bold ${fontSize}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(pt.no), pt.x, pt.y);
  });
}

// ── Table ───────────────────────────────────────────────
function updateTable() {
  tableBody.innerHTML = '';
  const sorted = [...state.points].sort((a, b) => a.no - b.no);
  sorted.forEach(pt => {
    const tr = document.createElement('tr');
    if (pt.no === state.selectedNo) tr.classList.add('active');
    tr.dataset.no = pt.no;
    tr.innerHTML = `<td>${pt.no}</td><td>${escHtml(pt.note || '')}</td>`;
    tr.addEventListener('click', () => selectMarker(pt.no));
    tableBody.appendChild(tr);
  });
}

function escHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ── Selection ───────────────────────────────────────────
function selectMarker(no) {
  state.selectedNo = no;
  updateTable();
  const pt = state.points.find(p => p.no === no);
  if (!pt) return;
  const note = pt.note || '';
  if (note === '고정문구') {
    isFixedText.checked = true;
    noteInput.value = '';
  } else if (note.startsWith('고정문구 / ')) {
    isFixedText.checked = true;
    noteInput.value = note.slice('고정문구 / '.length);
  } else {
    isFixedText.checked = false;
    noteInput.value = note;
  }
  noteInput.focus();
}

// ── Save note ───────────────────────────────────────────
function saveNote() {
  if (state.selectedNo === null) return;
  const extra = noteInput.value.trim();
  let newNote;
  if (isFixedText.checked) {
    newNote = extra ? '고정문구 / ' + extra : '고정문구';
  } else {
    newNote = extra;
  }
  const pt = state.points.find(p => p.no === state.selectedNo);
  if (pt) pt.note = newNote;
  updateTable();
}

applyBtn.addEventListener('click', saveNote);
noteInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveNote(); });

isFixedText.addEventListener('change', () => {
  saveNote();
  noteInput.focus();
});

// ── Canvas coordinate helper ─────────────────────────────
function canvasCoords(e) {
  const wrap = document.getElementById('canvasWrap');
  const rect = canvas.getBoundingClientRect();
  // Account for scroll inside wrap
  const scrollX = wrap.scrollLeft;
  const scrollY = wrap.scrollTop;
  // canvas may be scaled by CSS; compute actual scale
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: Math.round((e.clientX - rect.left + scrollX) * scaleX),
    y: Math.round((e.clientY - rect.top + scrollY) * scaleY),
  };
}

// ── Hit-test ────────────────────────────────────────────
function getClickedMarkerIndex(x, y) {
  const r = getRadius();
  // iterate reversed (top-most drawn = last)
  for (let i = state.points.length - 1; i >= 0; i--) {
    const pt = state.points[i];
    const dist = Math.hypot(pt.x - x, pt.y - y);
    if (dist <= r) return i;
  }
  return -1;
}

// ── Mouse events ─────────────────────────────────────────
canvas.addEventListener('mousedown', (e) => {
  if (!state.img) return;
  if (e.button !== 0) return; // left only
  e.preventDefault();

  // getBoundingClientRect() already accounts for scroll inside the wrap,
  // so we must NOT add wrap.scrollLeft/scrollTop (that would double-count).
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const x = Math.round((e.clientX - rect.left) * scaleX);
  const y = Math.round((e.clientY - rect.top) * scaleY);

  const idx = getClickedMarkerIndex(x, y);
  if (idx !== -1) {
    // Drag existing
    state.dragging = idx;
    state.dragOffsetX = x - state.points[idx].x;
    state.dragOffsetY = y - state.points[idx].y;
    selectMarker(state.points[idx].no);
  } else {
    // Add new
    const no = getStartNo();
    state.points.push({ no, x, y, color: state.markerColor, note: '' });
    setStartNo(no + 1);
    selectMarker(no);
    updateTable();
    redraw();
    noteInput.focus();
  }
});

canvas.addEventListener('mousemove', (e) => {
  if (state.dragging === null) return;
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const x = Math.round((e.clientX - rect.left) * scaleX);
  const y = Math.round((e.clientY - rect.top) * scaleY);

  const pt = state.points[state.dragging];
  pt.x = x - state.dragOffsetX;
  pt.y = y - state.dragOffsetY;
  redraw();
});

canvas.addEventListener('mouseup', () => { state.dragging = null; });
canvas.addEventListener('mouseleave', () => { state.dragging = null; });

// Right-click → delete
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (!state.img) return;
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const x = Math.round((e.clientX - rect.left) * scaleX);
  const y = Math.round((e.clientY - rect.top) * scaleY);

  const idx = getClickedMarkerIndex(x, y);
  if (idx === -1) return;

  const deletedNo = state.points[idx].no;
  state.points.splice(idx, 1);
  // renumber downward
  state.points.forEach(pt => { if (pt.no > deletedNo) pt.no -= 1; });
  const maxNo = state.points.length ? Math.max(...state.points.map(p => p.no)) : 0;
  setStartNo(maxNo + 1);
  if (state.selectedNo === deletedNo) { state.selectedNo = null; noteInput.value = ''; isFixedText.checked = false; }
  updateTable();
  redraw();
});

// ── Undo ────────────────────────────────────────────────
undoBtn.addEventListener('click', () => {
  if (!state.points.length) return;
  const popped = state.points.pop();
  setStartNo(popped.no);
  if (state.selectedNo === popped.no) { state.selectedNo = null; noteInput.value = ''; isFixedText.checked = false; }
  updateTable();
  redraw();
});

// ── Reset ───────────────────────────────────────────────
resetBtn.addEventListener('click', () => {
  if (!confirm('모든 마커를 초기화하시겠습니까?')) return;
  state.points = [];
  state.selectedNo = null;
  setStartNo(1);
  noteInput.value = '';
  isFixedText.checked = false;
  updateTable();
  redraw();
});

// ── Export ───────────────────────────────────────────────
exportBtn.addEventListener('click', () => {
  if (!state.img) { showToast('⚠️ 이미지를 먼저 불러오세요.'); return; }
  if (!state.points.length) { showToast('⚠️ 마커가 하나도 없습니다.'); return; }
  state.exportAction = 'download';
  exportModal.classList.add('show');
});

aiWikiBtn.addEventListener('click', () => {
  if (!state.img) { showToast('⚠️ 이미지를 먼저 불러오세요.'); return; }
  if (!state.points.length) { showToast('⚠️ 마커가 하나도 없습니다.'); return; }
  state.exportAction = 'ai';
  exportModal.classList.add('show');
});

cancelExportBtn.addEventListener('click', () => {
  exportModal.classList.remove('show');
});

confirmExportBtn.addEventListener('click', () => {
  exportModal.classList.remove('show');

  // ① 이미지 다운로드
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = state.img.width;
  exportCanvas.height = state.img.height;
  const ec = exportCanvas.getContext('2d');
  ec.drawImage(state.img, 0, 0);

  const r = getRadius();
  const fontSize = Math.max(10, Math.round(r * 1.1));

  state.points.forEach(pt => {
    const col = cssColor(pt.color);
    ec.beginPath();
    ec.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ec.fillStyle = col;
    ec.fill();
    ec.strokeStyle = '#ffffff';
    ec.lineWidth = 2;
    ec.stroke();
    ec.font = `bold ${fontSize}px Arial, sans-serif`;
    ec.textAlign = 'center';
    ec.textBaseline = 'middle';
    ec.fillStyle = '#ffffff';
    ec.fillText(String(pt.no), pt.x, pt.y);
  });

  // ② 텍스트 파일 생성
  const sorted = [...state.points].sort((a, b) => a.no - b.no);
  const numbers = sorted.map(p => p.no);
  const minNo = Math.min(...numbers);
  const maxNo = Math.max(...numbers);

  // 사용자 입력 정보
  const fileCode = fileCodeInput.value.trim() || '-';
  const menuCode = menuCodeInput.value.trim() || '-';
  const menuName = menuNameInput.value.trim() || '-';
  const author = authorInput.value.trim() || '미상';
  const wikiUrl = wikiUrlInput.value.trim() || '-';

  let txt = '[설계서 정보]\n';
  txt += `- 제목: ${fileCode}\n`;
  txt += `- 메뉴코드: ${menuCode}\n`;
  txt += `- 메뉴명: ${menuName}\n`;
  txt += `- 작성자: ${author}\n`;
  txt += `- 게시글 저장위치 URL: ${wikiUrl}\n\n`;

  txt += '[마커 기본 정보]\n';
  txt += `- 총 마커 개수: ${numbers.length}개\n`;
  txt += `- 마커 번호 범위: ${minNo}번 ~ ${maxNo}번\n`;
  txt += `- 등록된 번호 목록: ${numbers.join(', ')}\n\n`;
  txt += '[번호별 설명 / 고정문구]\n';
  sorted.forEach(pt => {
    if ((pt.note || '').trim()) {
      txt += `${pt.no} : ${pt.note}\n`;
    }
  });

  const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });

  if (state.exportAction === 'ai') {
    // 백엔드로 데이터 전송
    const btnOriginalText = confirmExportBtn.textContent;
    confirmExportBtn.textContent = '등록 중...⏳';
    confirmExportBtn.disabled = true;
    showToast('🚀 AI에게 데이터 전송 중...');

    fetch('http://localhost:3000/api/generate-wiki', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: exportCanvas.toDataURL('image/png'),
        promptData: txt
      })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          showToast('✅ 위키 등록 성공!');
          console.log('AI Response:', data.aiResponse);
        } else {
          showToast('❌ 오류 발생: ' + data.error);
        }
      })
      .catch(err => {
        console.error(err);
        showToast('❌ 서버 연결 실패 (서버가 실행 중인지 확인해주세요)');
      })
      .finally(() => {
        confirmExportBtn.textContent = btnOriginalText;
        confirmExportBtn.disabled = false;
        exportModal.classList.remove('show');
      });

  } else {
    // 기존 다운로드 로직
    const txtLink = document.createElement('a');
    txtLink.href = URL.createObjectURL(blob);
    txtLink.download = '출력물양식_마커설명.txt';
    setTimeout(() => txtLink.click(), 300);

    const imgLink = document.createElement('a');
    imgLink.href = exportCanvas.toDataURL('image/png');
    imgLink.download = '출력물양식_넘버링완성.png';
    imgLink.click();

    showToast('✅ 이미지와 설명 파일을 저장했습니다!');
    exportModal.classList.remove('show');
  }
});

// ── Keyboard shortcut: Ctrl+Z ────────────────────────────
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
    if (document.activeElement === noteInput) return;
    e.preventDefault();
    undoBtn.click();
  }
});

// ── Touch support (mobile) ───────────────────────────────
let touchId = null;
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  const t = e.changedTouches[0];
  touchId = t.identifier;
  simulateMouse('mousedown', t);
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  const t = [...e.changedTouches].find(tt => tt.identifier === touchId);
  if (t) simulateMouse('mousemove', t);
}, { passive: false });
canvas.addEventListener('touchend', (e) => {
  simulateMouse('mouseup', e.changedTouches[0]);
  touchId = null;
}, { passive: false });

function simulateMouse(type, touch) {
  canvas.dispatchEvent(new MouseEvent(type, {
    clientX: touch.clientX, clientY: touch.clientY,
    bubbles: true, cancelable: true, button: 0,
  }));
}

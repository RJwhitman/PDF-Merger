const { PDFDocument } = PDFLib;

let files = [];
let dragSrcIdx = null;

const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('file-input');
const fileList = document.getElementById('file-list');
const emptyState = document.getElementById('empty-state');
const dragHint = document.getElementById('drag-hint');
const mergeBtn = document.getElementById('merge-btn');
const clearBtn = document.getElementById('clear-btn');
const countBadge = document.getElementById('count-badge');
const outputName = document.getElementById('output-name');
const progressBar = document.getElementById('progress-bar');
const progressFill = document.getElementById('progress-fill');
const statusEl = document.getElementById('status');

// Drop zone events
dropzone.addEventListener('click', () => fileInput.click());
dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('drag-over'); });
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
dropzone.addEventListener('drop', e => {
  e.preventDefault();
  dropzone.classList.remove('drag-over');
  addFiles([...e.dataTransfer.files].filter(f => f.type === 'application/pdf'));
});
fileInput.addEventListener('change', () => {
  addFiles([...fileInput.files]);
  fileInput.value = '';
});

clearBtn.addEventListener('click', () => {
  files = [];
  renderList();
  setStatus('');
});

function formatBytes(b) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
  return (b / 1048576).toFixed(1) + ' MB';
}

function addFiles(newFiles) {
  newFiles.forEach(f => files.push(f));
  renderList();
  setStatus('');
}

function renderList() {
  countBadge.textContent = files.length + ' file' + (files.length !== 1 ? 's' : '');
  mergeBtn.disabled = files.length < 2;

  if (files.length === 0) {
    fileList.innerHTML = '';
    fileList.appendChild(emptyState);
    dragHint.style.display = 'none';
    return;
  }

  emptyState.remove();
  dragHint.style.display = 'block';

  fileList.innerHTML = '';
  files.forEach((f, i) => {
    const item = document.createElement('div');
    item.className = 'file-item';
    item.draggable = true;
    item.dataset.idx = i;
    item.innerHTML = `
      <span class="drag-handle">⠿</span>
      <span class="file-order">${i + 1}</span>
      <div class="file-icon">PDF</div>
      <div class="file-info">
        <div class="file-name">${f.name}</div>
        <div class="file-meta">${formatBytes(f.size)}</div>
      </div>
      <button class="file-remove" data-idx="${i}" title="Remove">×</button>
    `;

    item.addEventListener('dragstart', e => {
      dragSrcIdx = i;
      setTimeout(() => item.classList.add('dragging'), 0);
      e.dataTransfer.effectAllowed = 'move';
    });
    item.addEventListener('dragend', () => item.classList.remove('dragging'));
    item.addEventListener('dragover', e => {
      e.preventDefault();
      document.querySelectorAll('.file-item').forEach(el => el.classList.remove('drag-target'));
      item.classList.add('drag-target');
    });
    item.addEventListener('drop', e => {
      e.preventDefault();
      item.classList.remove('drag-target');
      if (dragSrcIdx === null || dragSrcIdx === i) return;
      const moved = files.splice(dragSrcIdx, 1)[0];
      files.splice(i, 0, moved);
      dragSrcIdx = null;
      renderList();
    });

    item.querySelector('.file-remove').addEventListener('click', e => {
      files.splice(+e.target.dataset.idx, 1);
      renderList();
    });

    fileList.appendChild(item);
  });
}

function setStatus(msg, type = '') {
  statusEl.textContent = msg;
  statusEl.className = 'status' + (type ? ' ' + type : '');
}

function setProgress(pct) {
  progressBar.classList.toggle('visible', pct > 0 && pct < 100);
  progressFill.style.width = pct + '%';
}

mergeBtn.addEventListener('click', async () => {
  if (files.length < 2) return;

  mergeBtn.disabled = true;
  mergeBtn.textContent = 'Merging...';
  setStatus('Reading files…');
  setProgress(10);

  try {
    const merged = await PDFDocument.create();

    for (let i = 0; i < files.length; i++) {
      setStatus(`Processing ${files[i].name}…`);
      setProgress(10 + Math.round((i / files.length) * 75));

      const bytes = await files[i].arrayBuffer();
      const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const pageIdxs = pdf.getPageIndices();
      const pages = await merged.copyPages(pdf, pageIdxs);
      pages.forEach(p => merged.addPage(p));
    }

    setStatus('Saving…');
    setProgress(90);

    const pdfBytes = await merged.save();
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    let name = outputName.value.trim() || 'merged';
    if (!name.endsWith('.pdf')) name += '.pdf';
    a.download = name;
    a.click();

    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setProgress(100);
    setStatus(`✓ Merged ${files.length} files → ${name}`, 'success');
    setTimeout(() => setProgress(0), 800);

  } catch (err) {
    setStatus('Error: ' + err.message, 'error');
    setProgress(0);
    console.error(err);
  }

  mergeBtn.textContent = 'Merge PDFs';
  mergeBtn.disabled = files.length < 2;
});

renderList();

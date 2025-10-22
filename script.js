import { hexToRgb, parseMarkdownHeaders } from './utils.js';
import { createPdfWithTOC, findHeaderPageNumbers } from './pdfGenerator.js';
import { saveSettings, loadSettings } from './settings.js';

document.getElementById('generateBtn').addEventListener('click', generateTOC);
document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  setupResetButton();
});

async function generateTOC() {
  const pdfFile = document.getElementById('pdfFile').files[0];
  const markdownText = document.getElementById('markdownText').value;
  const frontMarkdownText = document.getElementById('frontMarkdownText').value;
  const forceNewPage = document.getElementById('forceNewPage').checked;
  const pageNumbering = document.querySelector('input[name="pageNumbering"]:checked').value;
  const statusEl = document.getElementById('status');
  const downloadContainer = document.getElementById('download-container');
  const generateBtn = document.getElementById('generateBtn');
  const loadingSpinner = document.getElementById('loadingSpinner');

  const frontPageStyles = {
    title: {
      font: document.getElementById('frontTitleFont').value,
      color: hexToRgb(document.getElementById('frontTitleColor').value),
      size: parseInt(document.getElementById('frontTitleSize').value) || 24
    },
    h1: {
      font: document.getElementById('frontH1Font').value,
      color: hexToRgb(document.getElementById('frontH1Color').value),
      size: parseInt(document.getElementById('frontH1Size').value) || 20
    },
    h2: {
      font: document.getElementById('frontH2Font').value,
      color: hexToRgb(document.getElementById('frontH2Color').value),
      size: parseInt(document.getElementById('frontH2Size').value) || 16
    },
    paragraph: {
      font: document.getElementById('frontParagraphFont').value,
      color: hexToRgb(document.getElementById('frontParagraphColor').value),
      size: parseInt(document.getElementById('frontParagraphSize').value) || 12
    }
  };

  const tocStyles = {
    title: {
      font: document.getElementById('tocTitleFont').value,
      color: hexToRgb(document.getElementById('tocTitleColor').value),
      size: parseInt(document.getElementById('tocTitleSize').value) || 24
    },
    item: {
      font: document.getElementById('tocItemFont').value,
      color: hexToRgb(document.getElementById('tocItemColor').value),
      size: parseInt(document.getElementById('tocItemSize').value) || 12
    },
    pageNum: {
      font: document.getElementById('tocPageNumFont').value,
      color: hexToRgb(document.getElementById('tocPageNumColor').value),
      size: parseInt(document.getElementById('tocPageNumSize').value) || 12
    },
    leader: document.getElementById('tocLeader').value || '...'
  };

  statusEl.textContent = '';
  downloadContainer.innerHTML = '';

  if (!pdfFile || !markdownText) {
    statusEl.textContent = 'Please provide a PDF file and Markdown for the TOC.';
    statusEl.className = 'alert alert-danger';
    return;
  }

  saveSettings();

  generateBtn.disabled = true;
  loadingSpinner.style.display = 'inline-block';
  statusEl.textContent = 'Processing... This may take a moment.';
  statusEl.className = 'alert alert-info';

  try {
    const headers = parseMarkdownHeaders(markdownText);
    if (headers.length === 0) {
      throw new Error('No headers found in the Markdown text for the TOC.');
    }

    statusEl.textContent = 'Analyzing PDF to locate headers...';
    const headersWithPages = await findHeaderPageNumbers(pdfFile, headers);

    statusEl.textContent = 'Generating new PDF with Table of Contents...';
    const newPdfBytes = await createPdfWithTOC(
      pdfFile,
      headersWithPages,
      frontMarkdownText,
      forceNewPage,
      pageNumbering,
      frontPageStyles,
      tocStyles
    );

    const blob = new Blob([newPdfBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const downloadLink = document.createElement('a');
    downloadLink.href = url;
    downloadLink.download = `toc_${pdfFile.name}`;
    downloadLink.textContent = 'Download PDF with Table of Contents';
    downloadLink.className = 'btn btn-success';
    downloadContainer.appendChild(downloadLink);

    statusEl.textContent = 'Successfully generated PDF!';
    statusEl.className = 'alert alert-success';
  } catch (error) {
    console.error(error);
    statusEl.textContent = `An error occurred: ${error.message}`;
    statusEl.className = 'alert alert-danger';
  } finally {
    generateBtn.disabled = false;
    loadingSpinner.style.display = 'none';
  }
}


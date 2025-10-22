document.getElementById('generateBtn').addEventListener('click', generateTOC);
document.addEventListener('DOMContentLoaded', loadSettings);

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

  // Collect customization settings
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
    // 1. Parse Markdown to get headers
    const headers = parseMarkdownHeaders(markdownText);
    if (headers.length === 0) {
      throw new Error('No headers found in the Markdown text for the TOC.');
    }

    // 2. Find page numbers for each header in the PDF
    statusEl.textContent = 'Analyzing PDF to locate headers...';
    const headersWithPages = await findHeaderPageNumbers(pdfFile, headers);

    // 3. Generate the new PDF with a TOC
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

    // 4. Create a download link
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

// Utility function to convert hex color to RGB for PDFLib
function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return { r, g, b };
}

const fontUrls = {
  'Inter': './fonts/Inter/static/Inter_18pt-Regular.ttf',
  'InterBold': './fonts/Inter/static/Inter_18pt-Bold.ttf',
  'Source Code Pro': './fonts/Source_Code_Pro/static/SourceCodePro-Regular.ttf',
  'Source Code ProBold': './fonts/Source_Code_Pro/static/SourceCodePro-Bold.ttf',
};

let embeddedFonts = {};

async function loadAndEmbedAllFonts(pdfDoc) {
  pdfDoc.registerFontkit(fontkit);
  for (const fontName in fontUrls) {
    try {
      const url = fontUrls[fontName];
      const fontBytes = await fetch(url).then(res => res.arrayBuffer());
      embeddedFonts[fontName] = await pdfDoc.embedFont(fontBytes);
    } catch (error) {
      console.error(`Failed to load and embed font ${fontName}:`, error);
      // Fallback to a standard font if custom font fails to load
      if (fontName.includes('Bold')) {
        embeddedFonts[fontName] = await pdfDoc.embedFont(PDFLib.StandardFonts.HelveticaBold);
      } else {
        embeddedFonts[fontName] = await pdfDoc.embedFont(PDFLib.StandardFonts.Helvetica);
      }
    }
  }
}

// Utility function to get PDFLib font from string
function getPdfFont(fontName, pdfDoc) {
  // Try to get from embedded custom fonts first
  if (embeddedFonts[fontName]) {
    return embeddedFonts[fontName];
  }

  // Fallback to StandardFonts if not a custom embedded font
  const { StandardFonts } = PDFLib;
  const fontMap = {
    'Helvetica': StandardFonts.Helvetica,
    'HelveticaBold': StandardFonts.HelveticaBold,
    'TimesRoman': StandardFonts.TimesRoman,
    'TimesRomanBold': StandardFonts.TimesRomanBold,
    'Courier': StandardFonts.Courier,
    'CourierBold': StandardFonts.CourierBold
  };
  return pdfDoc.embedFont(fontMap[fontName] || StandardFonts.Helvetica);
}

function parseMarkdownHeaders(markdown) {
  const tokens = marked.lexer(markdown);
  return tokens
    .filter(token => token.type === 'heading')
    .map(header => ({
      ...header,
      text: header.text.replace(/\*\*|\*|_|\$/g, '').trim()
    }));
}

async function findHeaderPageNumbers(pdfFile, headers) {
  const pdfData = await pdfFile.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: pdfData }).promise;
  const numPages = pdf.numPages;

  const headerMap = new Map();
  headers.forEach(h => headerMap.set(h.text.trim(), { depth: h.depth, occurrences: [] }));

  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const viewport = page.getViewport({ scale: 1.0 });
    const pageHeight = viewport.height;

    let currentText = '';
    let currentY = 0;
    let minY = Infinity;
    let currentX = Infinity;
    let lineHeight = 0;

    for (const item of textContent.items) {
      if (Math.abs(currentY - item.transform[5]) > 1) {
        if (currentText) {
          const lineText = currentText.trim();
          for (const [headerText, headerInfo] of headerMap.entries()) {
            if (lineText === headerText) {
              if (!headerInfo.occurrences.some(o => o.page === i && Math.abs(o.y - minY) < 2)) {
                headerInfo.occurrences.push({ page: i, y: minY });
              }
            }
          }
        }
        currentText = '';
        minY = Infinity;
        currentX = Infinity;
      }
      currentText += item.str;
      currentY = item.transform[5];
      minY = Math.min(minY, item.transform[5]);
      currentX = Math.min(currentX, item.transform[4]);
      lineHeight = item.height;
    }

    if (currentText) {
      const isLineStart = currentX < 100;
      for (const [headerText, headerInfo] of headerMap.entries()) {
        if (
          currentText.trim() === headerText ||
          currentText.trim().startsWith(headerText + ' ') ||
          currentText.trim().endsWith(' ' + headerText) ||
          (isLineStart && currentText.includes(headerText) && currentText.trim().split(/\s+/).length < 10)
        ) {
          const isExactMatch = currentText.trim() === headerText;
          const isLineStartMatch = isLineStart && currentText.includes(headerText);

          if (isExactMatch || isLineStartMatch) {
            if (!headerInfo.occurrences.some(o => o.page === i && Math.abs(o.y - minY) < 2)) {
              headerInfo.occurrences.push({ page: i, y: minY });
            }
          }
        }
      }
    }
  }

  const headerPageCounters = new Map();
  return headers.map(h => {
    const headerText = h.text.trim();
    const headerInfo = headerMap.get(headerText);
    const counter = headerPageCounters.get(headerText) || 0;
    const occurrence = headerInfo && headerInfo.occurrences.length > counter ? headerInfo.occurrences[counter] : null;
    headerPageCounters.set(headerText, counter + 1);
    return { ...h, ...occurrence };
  });
}

async function drawMarkdown(page, markdown, { x, y, width, styles, pdfDoc }) {
	const { rgb } = PDFLib;
	const lineHeight = 20;
	const tokens = marked.lexer(markdown);
  const pageHeight = page.getHeight();
  const pageWidth = page.getWidth();
  const margin = x;
	const maxWidth = pageWidth - (margin * 2);

	for (const token of tokens) {
		if (y < 50) {
			break;
		}

		if (token.type === 'heading') {
			const style = token.depth === 1 ? styles.h1 : styles.h2; 
			const size = style.size;
			const color = rgb(style.color.r, style.color.g, style.color.b);
      const baseFont = await getPdfFont(style.font, pdfDoc);
      
      // Collect all text segments with their formatting info
      const segments = [];
      if (token.tokens) {
        for (const t of token.tokens) {
          const isBold = t.type === 'strong' || t.type === 'em';
          const currentFont = isBold ? await getPdfFont(style.font + 'Bold', pdfDoc) : baseFont;
          const textToDraw = t.text || t;
          segments.push({ text: textToDraw, font: currentFont, isBold });
        }
      } else {
        segments.push({ text: token.text, font: baseFont, isBold: false });
      }

      // Word wrap the heading text
      let currentLine = [];
      let currentLineWidth = 0;

      for (const segment of segments) {
        const words = segment.text.split(' ');
        
        for (let i = 0; i < words.length; i++) {
          const word = words[i];
          if (!word && i !== words.length - 1) continue;

          const wordWithSpace = word + (i < words.length - 1 ? ' ' : '');
          const wordWidth = segment.font.widthOfTextAtSize(wordWithSpace, size);

          // Check if adding this word exceeds the line width
          if (currentLineWidth > 0 && currentLineWidth + wordWidth > maxWidth) {
            // Draw the current line
            let drawX = margin;
            for (const seg of currentLine) {
              page.drawText(seg.text, {
                x: drawX,
                y: y,
                font: seg.font,
                size: size,
                color: color
              });
              drawX += seg.font.widthOfTextAtSize(seg.text, size);
            }
            y -= size + 5;
            currentLine = [];
            currentLineWidth = 0;
          }

          currentLine.push({ text: wordWithSpace, font: segment.font });
          currentLineWidth += wordWidth;
        }
      }

      // Draw any remaining text on the current line
      if (currentLine.length > 0) {
        let drawX = margin;
        for (const seg of currentLine) {
          page.drawText(seg.text, {
            x: drawX,
            y: y,
            font: seg.font,
            size: size,
            color: color
          });
          drawX += seg.font.widthOfTextAtSize(seg.text, size);
        }
        y -= size + 5;
      }

			y -= size + 10;
		} 
    else if (token.type === 'paragraph') {
			const font = await getPdfFont(styles.paragraph.font, pdfDoc);
			const size = styles.paragraph.size;
			const color = rgb(styles.paragraph.color.r, styles.paragraph.color.g, styles.paragraph.color.b);
      const paragraphLineHeight = size + 5;

      let currentX = x;

			for (const t of token.tokens) {
				const isBold = t.type === 'strong' || t.type === 'em';
				const currentFont = isBold ? await getPdfFont(styles.paragraph.font + 'Bold', pdfDoc) : font;
				const textToDraw = t.text || t;
        
        const lines = textToDraw.split('\n');
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const words = line.split(' ');

            if (i > 0) {
                y -= paragraphLineHeight;
                currentX = x;
            }

            for (const word of words) {
                if (!word) continue; 
                const wordWithSpace = word + ' ';
                const wordWidth = currentFont.widthOfTextAtSize(wordWithSpace, size);

                if (currentX > x && currentX + wordWidth > margin + maxWidth) {
                    y -= paragraphLineHeight;
                    currentX = x;
                }

                page.drawText(wordWithSpace, { x: currentX, y, font: currentFont, size, color });
                currentX += wordWidth;
            }
        }
			}
			y -= paragraphLineHeight;
		} else if (token.type === 'space') {
			y -= lineHeight;
		}
	}
	return y;
}

async function createPdfWithTOC(pdfFile, headersWithPages, frontMarkdownText, forceNewPage, pageNumbering, frontPageStyles, tocStyles) {
	const { PDFDocument, rgb, PDFName } = PDFLib;

	const existingPdfBytes = await pdfFile.arrayBuffer();
	const pdfDoc = await PDFDocument.load(existingPdfBytes);

  pdfDoc.registerFontkit(fontkit);
  await loadAndEmbedAllFonts(pdfDoc);

	const originalPageCount = pdfDoc.getPageCount(); // Store original page count
	const { width, height } = pdfDoc.getPage(0).getSize();
	const margin = 50;

	// ***** START OF NEW APPROACH *****
	// 1. Insert one page at the beginning to start with
	pdfDoc.insertPage(0);
	let currentPageIndex = 0;
	let y = height - margin;

	// 2. Draw front page if provided
	const hasFrontMatter = frontMarkdownText && frontMarkdownText.trim().length > 0;
	if (hasFrontMatter) {
		const frontPage = pdfDoc.getPage(0);
		y = await drawMarkdown(frontPage, frontMarkdownText, {
			x: margin,
			y: y,
			width: width - margin * 2,
			styles: frontPageStyles,
			pdfDoc
		});

		// If forceNewPage, insert a new page and reset y
		if (forceNewPage) {
			pdfDoc.insertPage(1);
			currentPageIndex = 1;
			y = height - margin;
		} else {
			// Continue on same page, adjust y for TOC
			y -= tocStyles.title.size + 20;
		}
	}

	// 3. Draw TOC title
	let tocPage = pdfDoc.getPage(currentPageIndex);
	const tocTitleFont = await getPdfFont(tocStyles.title.font, pdfDoc);
	tocPage.drawText('Table of Contents', {
		x: margin,
		y: y,
		font: tocTitleFont,
		size: tocStyles.title.size,
		color: rgb(tocStyles.title.color.r, tocStyles.title.color.g, tocStyles.title.color.b)
	});
	y -= tocStyles.title.size + 20;

	const lineHeight = tocStyles.item.size + 10;
	const leader = tocStyles.leader || '...';

	// 4. Draw TOC items, creating new pages as needed
	// We'll adjust page numbers after we know how many pages we used
	for (const header of headersWithPages) {
		if (y < margin) {
			// Need a new page
			pdfDoc.insertPage(currentPageIndex + 1);
			currentPageIndex++;
			tocPage = pdfDoc.getPage(currentPageIndex);
			y = height - margin;
		}

		const indent = (header.depth - 1) * 20;
		const size = tocStyles.item.size;
		const text = header.text;
		const itemFont = await getPdfFont(tocStyles.item.font, pdfDoc);
		const textWidth = itemFont.widthOfTextAtSize(text, size);

		// Draw header text
		tocPage.drawText(text, {
			x: margin + indent,
			y: y,
			font: itemFont,
			size: size,
			color: rgb(tocStyles.item.color.r, tocStyles.item.color.g, tocStyles.item.color.b)
		});

		// We'll come back and add page numbers and links after we know totalNewPages
		y -= lineHeight;
	}

	// 5. Now we know how many pages we actually used for front matter + TOC
	const totalNewPages = currentPageIndex + 1;

	// 6. Adjust page numbers and add links
	const headersWithCorrectedPages = headersWithPages.map(h => ({
		...h,
		page: h.page
			? pageNumbering === 'input'
				? h.page
				: h.page + totalNewPages
			: null
	}));

	// 7. Go back and draw page numbers and leader dots
	currentPageIndex = hasFrontMatter && forceNewPage ? 1 : 0;
	tocPage = pdfDoc.getPage(currentPageIndex);
	y = hasFrontMatter && !forceNewPage 
		? (await drawMarkdown(pdfDoc.getPage(0), frontMarkdownText, {
				x: margin, y: height - margin, width: width - margin * 2,
				styles: frontPageStyles, pdfDoc
			})) - tocStyles.title.size - 20 - tocStyles.title.size - 20
		: height - margin - tocStyles.title.size - 20;

	for (const header of headersWithCorrectedPages) {
		if (y < margin) {
			currentPageIndex++;
			tocPage = pdfDoc.getPage(currentPageIndex);
			y = height - margin;
		}

		const indent = (header.depth - 1) * 20;
		const size = tocStyles.item.size;
		const pageNum = header.page ? header.page.toString() : 'N/A';
		const itemFont = await getPdfFont(tocStyles.item.font, pdfDoc);
		const pageNumFont = await getPdfFont(tocStyles.pageNum.font, pdfDoc);
		const text = header.text;
		const textWidth = itemFont.widthOfTextAtSize(text, size);
		const pageNumWidth = pageNumFont.widthOfTextAtSize(pageNum, tocStyles.pageNum.size);

		// Calculate and draw leader dots
		const leaderStartX = margin + indent + textWidth + 5;
		const leaderEndX = width - margin - pageNumWidth - 5;
		const leaderWidth = leaderEndX - leaderStartX;
		const leaderCharWidth = itemFont.widthOfTextAtSize(leader, size);
		const numLeaders = Math.floor(leaderWidth / leaderCharWidth);
		const leaderText = leader.repeat(Math.max(1, numLeaders));

		if (leaderWidth > 0) {
			tocPage.drawText(leaderText, {
				x: leaderStartX,
				y: y,
				font: itemFont,
				size: size,
				color: rgb(tocStyles.item.color.r, tocStyles.item.color.g, tocStyles.item.color.b)
			});
		}

		// Draw page number
		tocPage.drawText(pageNum, {
			x: width - margin - pageNumWidth,
			y: y,
			font: pageNumFont,
			size: tocStyles.pageNum.size,
			color: rgb(tocStyles.pageNum.color.r, tocStyles.pageNum.color.g, tocStyles.pageNum.color.b)
		});

		// Add link
		if (header.page && header.y !== undefined && header.y !== null) {
			const targetPageIndex = pageNumbering === 'input'
				? (header.page - 1) + totalNewPages
				: header.page - 1;
			
			if (targetPageIndex >= 0 && targetPageIndex < pdfDoc.getPageCount()) {
				const targetPage = pdfDoc.getPage(targetPageIndex);
				const linkDestY = Math.min(header.y + 20, targetPage.getHeight());

				const link = pdfDoc.context.obj({
					Type: PDFName.of('Annot'),
					Subtype: PDFName.of('Link'),
					Rect: [margin + indent, y - 2, width - margin, y + size],
					Border: pdfDoc.context.obj([0, 0, 0]),
					Dest: pdfDoc.context.obj([targetPage.ref, PDFName.of('XYZ'), null, linkDestY, 0])
				});

				let annots = tocPage.node.lookup(PDFName.of('Annots'));
				if (!annots) {
					annots = pdfDoc.context.obj([]);
					tocPage.node.set(PDFName.of('Annots'), annots);
				}
				annots.push(link);
			}
		}

		y -= lineHeight;
	}
	// ***** END OF NEW APPROACH *****

	const newPdfBytes = await pdfDoc.save();
	return newPdfBytes;
}

function saveSettings() {
	const settings = {
		// Text areas
		markdownText: document.getElementById('markdownText').value,
		frontMarkdownText: document.getElementById('frontMarkdownText').value,

		// General options
		forceNewPage: document.getElementById('forceNewPage').checked,
		pageNumbering: document.querySelector('input[name="pageNumbering"]:checked').value,

		// Front page styles
		frontTitleFont: document.getElementById('frontTitleFont').value,
		frontTitleColor: document.getElementById('frontTitleColor').value,
		frontTitleSize: document.getElementById('frontTitleSize').value,
		frontH1Font: document.getElementById('frontH1Font').value,
		frontH1Color: document.getElementById('frontH1Color').value,
		frontH1Size: document.getElementById('frontH1Size').value,
		frontH2Font: document.getElementById('frontH2Font').value,
		frontH2Color: document.getElementById('frontH2Color').value,
		frontH2Size: document.getElementById('frontH2Size').value,
		frontParagraphFont: document.getElementById('frontParagraphFont').value,
		frontParagraphColor: document.getElementById('frontParagraphColor').value,
		frontParagraphSize: document.getElementById('frontParagraphSize').value,

		// TOC styles
		tocTitleFont: document.getElementById('tocTitleFont').value,
		tocTitleColor: document.getElementById('tocTitleColor').value,
		tocTitleSize: document.getElementById('tocTitleSize').value,
		tocItemFont: document.getElementById('tocItemFont').value,
		tocItemColor: document.getElementById('tocItemColor').value,
		tocItemSize: document.getElementById('tocItemSize').value,
		tocPageNumFont: document.getElementById('tocPageNumFont').value,
		tocPageNumColor: document.getElementById('tocPageNumColor').value,
		tocPageNumSize: document.getElementById('tocPageNumSize').value,
		tocLeader: document.getElementById('tocLeader').value
	};

	// Save the settings object to localStorage as a JSON string
	localStorage.setItem('tocGeneratorSettings', JSON.stringify(settings));
}

function loadSettings() {
	const savedSettings = localStorage.getItem('tocGeneratorSettings');
	if (!savedSettings) {
		return; // No saved settings found
	}

	const settings = JSON.parse(savedSettings);

	// Restore values, using a fallback (||) in case a key is missing
	document.getElementById('markdownText').value = settings.markdownText || '';
	document.getElementById('frontMarkdownText').value = settings.frontMarkdownText || '';

	document.getElementById('forceNewPage').checked = settings.forceNewPage || false;
	
	// Restore radio button
	const pageNumberingEl = document.querySelector(`input[name="pageNumbering"][value="${settings.pageNumbering}"]`);
	if (pageNumberingEl) {
		pageNumberingEl.checked = true;
	}

	// Restore Front page styles
	document.getElementById('frontTitleFont').value = settings.frontTitleFont || 'Helvetica';
	document.getElementById('frontTitleColor').value = settings.frontTitleColor || '#000000';
	document.getElementById('frontTitleSize').value = settings.frontTitleSize || '24';
	document.getElementById('frontH1Font').value = settings.frontH1Font || 'Helvetica';
	document.getElementById('frontH1Color').value = settings.frontH1Color || '#000000';
	document.getElementById('frontH1Size').value = settings.frontH1Size || '20';
	document.getElementById('frontH2Font').value = settings.frontH2Font || 'Helvetica';
	document.getElementById('frontH2Color').value = settings.frontH2Color || '#000000';
	document.getElementById('frontH2Size').value = settings.frontH2Size || '16';
	document.getElementById('frontParagraphFont').value = settings.frontParagraphFont || 'Helvetica';
	document.getElementById('frontParagraphColor').value = settings.frontParagraphColor || '#000000';
	document.getElementById('frontParagraphSize').value = settings.frontParagraphSize || '12';

	// Restore TOC styles
	document.getElementById('tocTitleFont').value = settings.tocTitleFont || 'HelveticaBold';
	document.getElementById('tocTitleColor').value = settings.tocTitleColor || '#000000';
	document.getElementById('tocTitleSize').value = settings.tocTitleSize || '24';
	document.getElementById('tocItemFont').value = settings.tocItemFont || 'Helvetica';
	document.getElementById('tocItemColor').value = settings.tocItemColor || '#000000';
	document.getElementById('tocItemSize').value = settings.tocItemSize || '12';
	document.getElementById('tocPageNumFont').value = settings.tocPageNumFont || 'Helvetica';
	document.getElementById('tocPageNumColor').value = settings.tocPageNumColor || '#000000';
	document.getElementById('tocPageNumSize').value = settings.tocPageNumSize || '12';
	document.getElementById('tocLeader').value = settings.tocLeader || '...';
}

const resetBtn = document.getElementById('resetBtn');
if (resetBtn) {
	resetBtn.addEventListener('click', () => {
		// Ask for confirmation to prevent accidental resets
		if (confirm('Are you sure you want to reset all settings to their default values?')) {
			// Remove the saved settings from localStorage
			localStorage.removeItem('tocGeneratorSettings');
			// Reload the page to apply the default state
			location.reload();
		}
	});
}
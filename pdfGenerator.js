import { hexToRgb, parseMarkdownHeaders } from './utils.js';
import { loadAndEmbedAllFonts, getPdfFont } from './pdfUtils.js';

export async function findHeaderPageNumbers(pdfFile, headers) {
  const pdfData = await pdfFile.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: pdfData }).promise;
  const numPages = pdf.numPages;

  const headerMap = new Map();
  headers.forEach(h => headerMap.set(h.text.trim(), { depth: h.depth, occurrences: [] }));

  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const viewport = page.getViewport({ scale: 1.0 });

    let currentText = '';
    let currentY = 0;
    let minY = Infinity;
    let currentX = Infinity;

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

      let currentLine = [];
      let currentLineWidth = 0;

      for (const segment of segments) {
        const words = segment.text.split(' ');
        
        for (let i = 0; i < words.length; i++) {
          const word = words[i];
          if (!word && i !== words.length - 1) continue;

          const wordWithSpace = word + (i < words.length - 1 ? ' ' : '');
          const wordWidth = segment.font.widthOfTextAtSize(wordWithSpace, size);

          if (currentLineWidth > 0 && currentLineWidth + wordWidth > maxWidth) {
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

export async function createPdfWithTOC(pdfFile, headersWithPages, frontMarkdownText, forceNewPage, pageNumbering, frontPageStyles, tocStyles) {
	const { PDFDocument, rgb, PDFName } = PDFLib;

	const existingPdfBytes = await pdfFile.arrayBuffer();
	const pdfDoc = await PDFDocument.load(existingPdfBytes);

  pdfDoc.registerFontkit(fontkit);
  await loadAndEmbedAllFonts(pdfDoc);

	const originalPageCount = pdfDoc.getPageCount();
	const { width, height } = pdfDoc.getPage(0).getSize();
	const margin = 50;

	pdfDoc.insertPage(0);
	let currentPageIndex = 0;
	let y = height - margin;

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

		if (forceNewPage) {
			pdfDoc.insertPage(1);
			currentPageIndex = 1;
			y = height - margin;
		}
			else {
			y -= tocStyles.title.size + 20;
		}
	}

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

	for (const header of headersWithPages) {
		if (y < margin) {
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

		tocPage.drawText(text, {
			x: margin + indent,
			y: y,
			font: itemFont,
			size: size,
			color: rgb(tocStyles.item.color.r, tocStyles.item.color.g, tocStyles.item.color.b)
		});

		y -= lineHeight;
	}

	const totalNewPages = currentPageIndex + 1;

	const headersWithCorrectedPages = headersWithPages.map(h => ({
		...h,
		page: h.page
			? pageNumbering === 'input'
				? h.page
				: h.page + totalNewPages
			: null
	}));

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

		tocPage.drawText(pageNum, {
			x: width - margin - pageNumWidth,
			y: y,
			font: pageNumFont,
			size: tocStyles.pageNum.size,
			color: rgb(tocStyles.pageNum.color.r, tocStyles.pageNum.color.g, tocStyles.pageNum.color.b)
		});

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

	const newPdfBytes = await pdfDoc.save();
	return newPdfBytes;
}

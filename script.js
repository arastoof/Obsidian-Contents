document.getElementById('generateBtn').addEventListener('click', generateTOC);

async function generateTOC() {
    const pdfFile = document.getElementById('pdfFile').files[0];
    const markdownText = document.getElementById('markdownText').value;
    const statusEl = document.getElementById('status');
    const downloadContainer = document.getElementById('download-container');
    const generateBtn = document.getElementById('generateBtn');
    const loadingSpinner = document.getElementById('loadingSpinner');

    statusEl.textContent = '';
    downloadContainer.innerHTML = '';

    if (!pdfFile || !markdownText) {
        statusEl.textContent = 'Please provide both a PDF file and Markdown text.';
        statusEl.className = 'alert alert-danger';
        return;
    }

    generateBtn.disabled = true;
    loadingSpinner.style.display = 'inline-block';
    statusEl.textContent = 'Processing... This may take a moment.';
    statusEl.className = 'alert alert-info';

    try {
        // 1. Parse Markdown to get headers
        const headers = parseMarkdownHeaders(markdownText);
        if (headers.length === 0) {
            throw new Error('No headers found in the Markdown text.');
        }

        // 2. Find page numbers for each header in the PDF
        statusEl.textContent = 'Analyzing PDF to locate headers...';
        const headersWithPages = await findHeaderPageNumbers(pdfFile, headers);

        // 3. Generate the new PDF with a TOC
        statusEl.textContent = 'Generating new PDF with Table of Contents...';
        const newPdfBytes = await createPdfWithTOC(pdfFile, headersWithPages);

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

    const headerOccurrences = new Map();
    headers.forEach(h => headerOccurrences.set(h.text.trim(), []));

    for (let i = 1; i <= numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map(item => item.str).join(' ');

        for (const header of headers) {
            const headerText = header.text.trim();
            if (pageText.includes(headerText)) {
                const occurrences = headerOccurrences.get(headerText);
                if (!occurrences.includes(i)) { // Avoid adding duplicate pages for the same header on the same page
                    occurrences.push(i);
                }
            }
        }
    }

    const headerPageCounters = new Map();
    return headers.map(h => {
        const headerText = h.text.trim();
        const occurrences = headerOccurrences.get(headerText);
        const counter = headerPageCounters.get(headerText) || 0;
        const page = occurrences && occurrences.length > counter ? occurrences[counter] : null;
        headerPageCounters.set(headerText, counter + 1);
        return { ...h, page };
    });
}

async function createPdfWithTOC(pdfFile, headersWithPages) {
    const { PDFDocument, rgb, StandardFonts, PDFName } = PDFLib;

    const existingPdfBytes = await pdfFile.arrayBuffer();
    const pdfDoc = await PDFDocument.load(existingPdfBytes);
    const { width, height } = pdfDoc.getPage(0).getSize();
    const margin = 50;
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

    // Dry run to calculate TOC pages
    let tocPages = 1;
    let y = height - margin * 1.5 - 40; // Start below title
    for (const header of headersWithPages) {
        if (y < margin) {
            tocPages++;
            y = height - margin * 1.5;
        }
        y -= 20;
    }

    // Add page numbers to headers, considering TOC pages
    const headersWithCorrectedPages = headersWithPages.map(h => ({
        ...h,
        page: h.page ? h.page + tocPages : null
    }));

    // Create TOC pages
    for (let i = 0; i < tocPages; i++) {
        pdfDoc.insertPage(i);
    }

    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    // Draw TOC content
    let currentPageIndex = 0;
    let tocPage = pdfDoc.getPage(currentPageIndex);
    y = height - margin * 1.5;

    // Title on the first page
    tocPage.drawText('Table of Contents', {
        x: margin,
        y: y,
        font: boldFont,
        size: 24,
        color: rgb(0, 0, 0),
    });
    y -= 40;

    for (const header of headersWithCorrectedPages) {
        if (y < margin) {
            currentPageIndex++;
            tocPage = pdfDoc.getPage(currentPageIndex);
            y = height - margin * 1.5;
        }

        const indent = (header.depth - 1) * 20;
        const size = 12;
        const text = header.text;
        const pageNum = header.page ? header.page.toString() : 'N/A';
        const textWidth = font.widthOfTextAtSize(text, size);

        tocPage.drawText(text, {
            x: margin + indent,
            y: y,
            font: font,
            size: size,
            color: rgb(0.1, 0.1, 0.1),
        });

        const pageNumWidth = font.widthOfTextAtSize(pageNum, size);
        tocPage.drawText(pageNum, {
            x: width - margin - pageNumWidth,
            y: y,
            font: font,
            size: size,
            color: rgb(0.1, 0.1, 0.1),
        });

        if (header.page) {
            const targetPage = pdfDoc.getPage(header.page - 1);
            const link = pdfDoc.context.obj({
                Type: 'Annot',
                Subtype: 'Link',
                Rect: [margin + indent, y, margin + indent + textWidth, y + size],
                Border: [0, 0, 0],
                Dest: [targetPage.ref, 'Fit'],
            });
            
            let annots = tocPage.node.lookup(PDFName.of('Annots'));
            if (!annots) {
                annots = pdfDoc.context.obj([]);
                tocPage.node.set(PDFName.of('Annots'), annots);
            }
            annots.push(link);
        }
        
        y -= 20;
    }

    const newPdfBytes = await pdfDoc.save();
    return newPdfBytes;
}

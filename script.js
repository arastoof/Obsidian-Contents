document.getElementById('generateBtn').addEventListener('click', generateTOC);

async function generateTOC() {
    const pdfFile = document.getElementById('pdfFile').files[0];
    const markdownText = document.getElementById('markdownText').value;
    const frontMarkdownText = document.getElementById('frontMarkdownText').value;
    const statusEl = document.getElementById('status');
    const downloadContainer = document.getElementById('download-container');
    const generateBtn = document.getElementById('generateBtn');
    const loadingSpinner = document.getElementById('loadingSpinner');

    statusEl.textContent = '';
    downloadContainer.innerHTML = '';

    if (!pdfFile || !markdownText) {
        statusEl.textContent = 'Please provide a PDF file and Markdown for the TOC.';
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
            throw new Error('No headers found in the Markdown text for the TOC.');
        }

        // 2. Find page numbers for each header in the PDF
        statusEl.textContent = 'Analyzing PDF to locate headers...';
        const headersWithPages = await findHeaderPageNumbers(pdfFile, headers);

        // 3. Generate the new PDF with a TOC
        statusEl.textContent = 'Generating new PDF with Table of Contents...';
        const newPdfBytes = await createPdfWithTOC(pdfFile, headersWithPages, frontMarkdownText);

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
        let currentX = Infinity; // Track X position to detect line starts
        let lineHeight = 0;

        for (const item of textContent.items) {
            // Check if we've moved to a new line (Y coordinate changed significantly)
            if (Math.abs(currentY - item.transform[5]) > 1) {
                if (currentText) {
                    // In Markdown, headers are ALWAYS the only thing on their line
                    // So we match only if the entire line (trimmed) equals the header text
                    const lineText = currentText.trim();
                    
                    for (const [headerText, headerInfo] of headerMap.entries()) {
                        // Exact match only - the line must contain only the header text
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
            currentX = Math.min(currentX, item.transform[4]); // Track leftmost X position
            lineHeight = item.height;
        }
        
        // Process final line
        if (currentText) {
            const isLineStart = currentX < 100;
            for (const [headerText, headerInfo] of headerMap.entries()) {
                if (currentText.trim() === headerText || 
                    currentText.trim().startsWith(headerText + ' ') ||
                    currentText.trim().endsWith(' ' + headerText) ||
                    (isLineStart && currentText.includes(headerText) && currentText.trim().split(/\s+/).length < 10)) {
                    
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

async function drawMarkdown(page, markdown, { x, y, width, font, boldFont, fonts }) {

    const { PDFDocument, rgb, StandardFonts } = PDFLib;

    const lineHeight = 20;

    const tokens = marked.lexer(markdown);



    for (const token of tokens) {

        if (y < 50) {

            // Not enough space, should ideally create a new page

            break;

        }



        if (token.type === 'heading') {

            const size = 24 - (token.depth - 1) * 4;

            const text = token.text;

            

            if (token.tokens) {

                let currentX = x;

                for (const t of token.tokens) {

                    const isBold = t.type === 'strong' || t.type === 'em';

                    const currentFont = isBold ? boldFont : font;

                    const textToDraw = t.text || t;

                    const lines = textToDraw.split('\n');



                    for (let i = 0; i < lines.length; i++) {

                        const line = lines[i];

                        if (i > 0) {

                            y -= size + 5; 

                            currentX = x;

                        }

                        page.drawText(line, {

                            x: currentX,

                            y: y,

                            font: currentFont,

                            size: size,

                            color: rgb(0, 0, 0),

                        });

                        currentX += currentFont.widthOfTextAtSize(line, size);

                    }

                }

            } else {

                 page.drawText(text, {

                    x: x,

                    y: y,

                    font: boldFont,

                    size: size,

                    color: rgb(0, 0, 0),

                });

            }

            y -= size + 10;

        } else if (token.type === 'paragraph') {

            let currentX = x;

            for (const t of token.tokens) {

                const isBold = t.type === 'strong' || t.type === 'em';

                const currentFont = isBold ? boldFont : font;

                const textToDraw = t.text || t;

                const lines = textToDraw.split('\n');



                for (let i = 0; i < lines.length; i++) {

                    const line = lines[i];

                    if (i > 0) {

                        y -= 12 + 5;

                        currentX = x;

                    }

                    page.drawText(line, {

                        x: currentX,

                        y: y,

                        font: currentFont,

                        size: 12,

                        color: rgb(0.1, 0.1, 0.1),

                    });

                    currentX += currentFont.widthOfTextAtSize(line, 12);

                }

            }

            y -= lineHeight;

        } else if (token.type === 'space') {

            y -= lineHeight;

        }

    }

    return y;

}



async function createPdfWithTOC(pdfFile, headersWithPages, frontMarkdownText) {



    const { PDFDocument, rgb, StandardFonts, PDFName } = PDFLib;







    const existingPdfBytes = await pdfFile.arrayBuffer();



    const pdfDoc = await PDFDocument.load(existingPdfBytes);



    const { width, height } = pdfDoc.getPage(0).getSize();



    const margin = 50;



    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);



    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);







    let tocPages = 1;



    let y = height - margin * 1.5 - 40;



    for (const header of headersWithPages) {



        if (y < margin) {



            tocPages++;



            y = height - margin * 1.5;



        }



        y -= 20;



    }







    let totalNewPages = tocPages;



    let tocStartIndex = 0;







    if (frontMarkdownText) {



        pdfDoc.insertPage(0);



        const frontMatterY = await drawMarkdown(pdfDoc.getPage(0), frontMarkdownText, {



            x: margin,



            y: height - margin,



            width: width - margin * 2,



            font,



            boldFont



        });







        if (frontMatterY < height - margin * 1.5 - 40) {



            tocStartIndex = 1;



            totalNewPages++;



        } else {



            tocStartIndex = 0;



        }



    } else {



        for (let i = 0; i < tocPages; i++) {



            pdfDoc.insertPage(i);



        }



    }



    



    if(tocStartIndex == 1) {



        for (let i = 1; i < totalNewPages; i++) {



            pdfDoc.insertPage(i);



        }



    }











    const headersWithCorrectedPages = headersWithPages.map(h => ({



        ...h,



        page: h.page ? h.page + totalNewPages : null



    }));







    let currentPageIndex = tocStartIndex;



    let tocPage = pdfDoc.getPage(currentPageIndex);



    y = height - margin * 1.5;



    if (tocStartIndex === 0 && frontMarkdownText) {



        const frontMatterY = await drawMarkdown(pdfDoc.getPage(0), frontMarkdownText, {



            x: margin,



            y: height - margin,



            width: width - margin * 2,



            font,



            boldFont



        });



        y = frontMatterY - 40;



    }







    tocPage.drawText('Table of Contents', {



        x: margin,



        y: y,



        font: boldFont,



        size: 24,



        color: rgb(0, 0, 0),



    });



    y -= 40;







    const lineHeight = 20;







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



        const pageNumWidth = font.widthOfTextAtSize(pageNum, size);







        tocPage.drawText(text, {



            x: margin + indent,



            y: y,



            font: font,



            size: size,



            color: rgb(0.1, 0.1, 0.1),



        });







        tocPage.drawText(pageNum, {



            x: width - margin - pageNumWidth,



            y: y,



            font: font,



            size: size,



            color: rgb(0.1, 0.1, 0.1),



        });







        if (header.page && header.y !== undefined && header.y !== null) {



            const targetPageIndex = header.page - 1;



            if (targetPageIndex >= 0 && targetPageIndex < pdfDoc.getPageCount()) {



                const targetPage = pdfDoc.getPage(targetPageIndex);



                



                const linkDestY = Math.min(header.y + 20, targetPage.getHeight());



                



                const link = pdfDoc.context.obj({



                    Type: PDFName.of('Annot'),



                    Subtype: PDFName.of('Link'),



                    Rect: [margin + indent, y - size / 2, margin + indent + textWidth + 5, y + size / 2 + 2],



                    Border: pdfDoc.context.obj([0, 0, 0]),



                    Dest: pdfDoc.context.obj([targetPage.ref, PDFName.of('XYZ'), null, linkDestY, 0]),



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

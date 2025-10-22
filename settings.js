export function saveSettings() {
	const settings = {
		markdownText: document.getElementById('markdownText').value,
		frontMarkdownText: document.getElementById('frontMarkdownText').value,

		forceNewPage: document.getElementById('forceNewPage').checked,
		pageNumbering: document.querySelector('input[name="pageNumbering"]:checked').value,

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

	localStorage.setItem('tocGeneratorSettings', JSON.stringify(settings));
}

export function loadSettings() {
	const savedSettings = localStorage.getItem('tocGeneratorSettings');
	if (!savedSettings) {
		return;
	}

	const settings = JSON.parse(savedSettings);

	document.getElementById('markdownText').value = settings.markdownText || '';
	document.getElementById('frontMarkdownText').value = settings.frontMarkdownText || '';

	document.getElementById('forceNewPage').checked = settings.forceNewPage || false;
	
	const pageNumberingEl = document.querySelector(`input[name="pageNumbering"][value="${settings.pageNumbering}"]`);
	if (pageNumberingEl) {
		pageNumberingEl.checked = true;
	}

	document.getElementById('frontTitleFont').value = settings.frontTitleFont || 'Inter';
	document.getElementById('frontTitleColor').value = settings.frontTitleColor || '#000000';
	document.getElementById('frontTitleSize').value = settings.frontTitleSize || '24';
	document.getElementById('frontH1Font').value = settings.frontH1Font || 'Inter';
	document.getElementById('frontH1Color').value = settings.frontH1Color || '#000000';
	document.getElementById('frontH1Size').value = settings.frontH1Size || '20';
	document.getElementById('frontH2Font').value = settings.frontH2Font || 'Inter';
	document.getElementById('frontH2Color').value = settings.frontH2Color || '#000000';
	document.getElementById('frontH2Size').value = settings.frontH2Size || '16';
	document.getElementById('frontParagraphFont').value = settings.frontParagraphFont || 'Inter';
	document.getElementById('frontParagraphColor').value = settings.frontParagraphColor || '#000000';
	document.getElementById('frontParagraphSize').value = settings.frontParagraphSize || '12';

	document.getElementById('tocTitleFont').value = settings.tocTitleFont || 'Inter';
	document.getElementById('tocTitleColor').value = settings.tocTitleColor || '#000000';
	document.getElementById('tocTitleSize').value = settings.tocTitleSize || '24';
	document.getElementById('tocItemFont').value = settings.tocItemFont || 'Inter';
	document.getElementById('tocItemColor').value = settings.tocItemColor || '#000000';
	document.getElementById('tocItemSize').value = settings.tocItemSize || '12';
	document.getElementById('tocPageNumFont').value = settings.tocPageNumFont || 'Inter';
	document.getElementById('tocPageNumColor').value = settings.tocPageNumColor || '#000000';
	document.getElementById('tocPageNumSize').value = settings.tocPageNumSize || '12';
	document.getElementById('tocLeader').value = settings.tocLeader || '...';
}

export function setupResetButton() {
    const resetBtn = document.getElementById('resetBtn');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            if (confirm('Are you sure you want to reset all settings to their default values?')) {
                localStorage.removeItem('tocGeneratorSettings');
                location.reload();
            }
        });
    }
}
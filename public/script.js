let subreddits = [];
let currentResults = '';
let fetchedTitles = {}; // Store fetched titles: {subreddit: [titles]}
let rephrasedData = {}; // Store rephrased data: {subreddit: [{original, rephrased}]}
let isRephrased = false; // Track if titles have been rephrased

// DOM elements
const subredditInput = document.getElementById('subreddit-input');
const numPostsInput = document.getElementById('num-posts');
const timeRangeSelect = document.getElementById('time-range');
const rephraseStyleInput = document.getElementById('rephrase-style');
const addBtn = document.getElementById('add-btn');
const fetchBtn = document.getElementById('fetch-btn');
const rephraseBtn = document.getElementById('rephrase-btn');
const saveBtn = document.getElementById('save-btn');
const saveRephrasedBtn = document.getElementById('save-rephrased-btn');
const subredditList = document.getElementById('subreddit-list');
const resultsContainer = document.getElementById('results-container');
const collapseAllBtn = document.getElementById('collapse-all-btn');
const expandAllBtn = document.getElementById('expand-all-btn');
const backToTopBtn = document.getElementById('back-to-top-btn');
const themeToggle = document.getElementById('theme-toggle');

// Add subreddit(s) - supports multiple subreddits separated by comma or period
addBtn.addEventListener('click', () => {
    const inputValue = subredditInput.value.trim();
    if (!inputValue) return;
    
    // Split by comma or period, then trim each item
    const subredditsToAdd = inputValue
        .split(/[,.]/)
        .map(s => s.trim())
        .filter(s => s.length > 0);
    
    let addedCount = 0;
    subredditsToAdd.forEach(subreddit => {
        if (!subreddits.includes(subreddit)) {
            subreddits.push(subreddit);
            addedCount++;
        }
    });
    
    if (addedCount > 0) {
        subredditInput.value = '';
        updateSubredditList();
    }
});

// Add subreddit on Enter key
subredditInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        e.preventDefault();
        addBtn.click();
    }
});

// Remove subreddit
function removeSubreddit(subreddit) {
    subreddits = subreddits.filter(s => s !== subreddit);
    updateSubredditList();
}

// Update subreddit list display
function updateSubredditList() {
    if (subreddits.length === 0) {
        subredditList.innerHTML = '<p style="color: #999; font-style: italic;">No subreddits added yet</p>';
    } else {
        subredditList.innerHTML = subreddits.map(subreddit => `
            <div class="subreddit-item">
                <span>${subreddit}</span>
                <button class="btn btn-remove" onclick="removeSubreddit('${subreddit}')">− Remove</button>
            </div>
        `).join('');
    }
}

// Make removeSubreddit available globally for onclick
window.removeSubreddit = removeSubreddit;

// Fetch titles
fetchBtn.addEventListener('click', async () => {
    if (subreddits.length === 0) {
        alert('Please add at least one subreddit');
        return;
    }

    const numPosts = parseInt(numPostsInput.value);
    const timeRange = timeRangeSelect.value;

    if (numPosts < 1) {
        alert('Number of posts must be at least 1');
        return;
    }

    // Disable button and show loading
    fetchBtn.disabled = true;
    fetchBtn.classList.add('fetching');
    fetchBtn.textContent = 'Fetching...';
    rephraseBtn.disabled = true;
    resultsContainer.innerHTML = '<div style="text-align: center; padding: 40px; color: #4a5568;">Fetching titles from Reddit...</div>';

    try {
        const response = await fetch('/api/fetch-titles', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                subreddits: subreddits,
                numPosts: numPosts,
                timeRange: timeRange
            })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to fetch titles');
        }

        const data = await response.json();
        fetchedTitles = data; // Store fetched titles
        isRephrased = false; // Reset rephrase status
        rephrasedData = {}; // Clear rephrased data
        
        // Show success message briefly
        resultsContainer.innerHTML = '<div style="text-align: center; padding: 20px; color: #38a169; background: #c6f6d5; border-radius: 8px; border: 2px solid #38a169; margin-bottom: 20px;">✓ Titles fetched successfully!</div>';
        
        setTimeout(() => {
            formatAndDisplayResults(data, false);
        }, 300);
        
        rephraseBtn.disabled = false; // Enable rephrase button
        saveBtn.disabled = false;
        saveRephrasedBtn.disabled = true; // Disable save rephrased button (no rephrased data yet)
    } catch (error) {
        resultsContainer.innerHTML = `<div style="padding: 20px; color: #e53e3e; background: #fed7d7; border-radius: 8px; border: 2px solid #e53e3e;">Error: ${error.message}</div>`;
        console.error('Error fetching titles:', error);
    } finally {
        fetchBtn.disabled = false;
        fetchBtn.classList.remove('fetching');
        fetchBtn.textContent = 'Fetch Titles';
    }
});

// Rephrase titles with Grok AI
rephraseBtn.addEventListener('click', async () => {
    if (!fetchedTitles || Object.keys(fetchedTitles).length === 0) {
        alert('Please fetch titles first');
        return;
    }

    // Collect all titles from all subreddits
    const allTitles = [];
    for (const [subreddit, titles] of Object.entries(fetchedTitles)) {
        allTitles.push(...titles);
    }

    if (allTitles.length === 0) {
        alert('No titles to rephrase');
        return;
    }

    // Disable button and show loading
    rephraseBtn.disabled = true;
    rephraseBtn.classList.add('fetching');
    rephraseBtn.textContent = 'Rephrasing...';
    
    // Show progress indicator
    const totalTitles = allTitles.length;
    const progressHtml = `
        <div style="text-align: center; padding: 40px; color: #4a5568;">
            <div style="font-size: 1.2rem; margin-bottom: 20px; font-weight: 600;">Rephrasing titles with Grok AI...</div>
            <div style="background: #e2e8f0; border-radius: 10px; height: 20px; margin-bottom: 12px; overflow: hidden;">
                <div id="rephrase-progress" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); height: 100%; width: 0%; transition: width 0.3s ease; border-radius: 10px;"></div>
            </div>
            <div id="rephrase-progress-text" style="font-size: 0.9rem; color: #718096;">0 / ${totalTitles} titles processed</div>
            <div style="margin-top: 16px; font-size: 0.85rem; color: #a0aec0;">This may take a while...</div>
        </div>
    `;
    resultsContainer.innerHTML = progressHtml;

    try {
        const rephraseStyle = rephraseStyleInput.value.trim();
        
        // Get progress elements
        const progressBar = document.getElementById('rephrase-progress');
        const progressText = document.getElementById('rephrase-progress-text');
        
        // Use fetch with streaming response
        const response = await fetch('/api/rephrase-titles', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                titles: allTitles,
                style: rephraseStyle || undefined
            })
        });

        if (!response.ok) {
            throw new Error('Failed to start rephrasing');
        }

        // Read the stream
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let rephrasedResponse = null;

        while (true) {
            const { done, value } = await reader.read();
            
            if (done) break;
            
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || ''; // Keep incomplete line in buffer
            
            for (const line of lines) {
                if (line.startsWith('data: ')) {
                    try {
                        const data = JSON.parse(line.slice(6));
                        
                        if (data.type === 'progress') {
                            // Update progress bar
                            const percentage = data.percentage || 0;
                            if (progressBar) {
                                progressBar.style.width = `${percentage}%`;
                            }
                            if (progressText) {
                                progressText.textContent = `${data.current} / ${data.total} titles processed (${percentage}%)`;
                            }
                        } else if (data.type === 'complete') {
                            rephrasedResponse = data.data;
                        } else if (data.type === 'error') {
                            throw new Error(data.error || 'Rephrasing failed');
                        }
                    } catch (parseError) {
                        console.error('Error parsing SSE data:', parseError);
                    }
                }
            }
        }

        if (!rephrasedResponse) {
            throw new Error('No rephrased data received');
        }
        
        // Map rephrased titles back to subreddits
        const rephrasedBySubreddit = {};
        let titleIndex = 0;
        
        for (const [subreddit, titles] of Object.entries(fetchedTitles)) {
            rephrasedBySubreddit[subreddit] = titles.map(() => {
                const item = rephrasedResponse[titleIndex];
                titleIndex++;
                return item;
            });
        }

        isRephrased = true;
        rephrasedData = rephrasedBySubreddit; // Store rephrased data
        
        // Show completion message
        resultsContainer.innerHTML = '<div style="text-align: center; padding: 20px; color: #38a169; background: #c6f6d5; border-radius: 8px; border: 2px solid #38a169; margin-bottom: 20px;">✓ Rephrasing complete! Displaying results...</div>';
        
        // Small delay for visual feedback
        setTimeout(() => {
            formatAndDisplayResults(rephrasedBySubreddit, true);
        }, 300);
        
        saveBtn.disabled = false;
        saveRephrasedBtn.disabled = false; // Enable save rephrased button
    } catch (error) {
        resultsContainer.innerHTML = `<div style="padding: 20px; color: #e53e3e; background: #fed7d7; border-radius: 8px; border: 2px solid #e53e3e;">Error: ${error.message}</div>`;
        console.error('Error rephrasing titles:', error);
    } finally {
        rephraseBtn.disabled = false;
        rephraseBtn.classList.remove('fetching');
        rephraseBtn.textContent = 'Rephrase with Grok AI';
    }
});

// Format and display results
function formatAndDisplayResults(data, showRephrased = false) {
    let html = '';
    let formattedText = '';
    
        for (const [subreddit, titles] of Object.entries(data)) {
        formattedText += `Ομαδική ${subreddit}:\n`;
        
        const groupId = `group-${subreddit.replace(/[^a-zA-Z0-9]/g, '-')}`;
        
        html += `
            <div class="subreddit-group" data-group-id="${groupId}">
                <div class="subreddit-group-header" onclick="toggleGroup('${groupId}')">
                    <div class="group-header-content">
                        <span class="group-icon">▼</span>
                        <span class="group-title">Ομαδική ${subreddit}</span>
                        <span class="group-count">(${titles.length} titles)</span>
                    </div>
                </div>
                <div class="titles-list" id="${groupId}-content">
        `;
        
        titles.forEach((titleItem, index) => {
            const original = typeof titleItem === 'string' ? titleItem : titleItem.original;
            const rephrased = typeof titleItem === 'string' ? null : titleItem.rephrased;
            
            if (showRephrased && rephrased) {
                formattedText += `${index + 1}. ${original}\n   → ${rephrased}\n\n`;
                
                // Create unique ID for this title item
                const itemId = `${subreddit}-${index}`;
                
                html += `
                    <div class="title-item" id="title-item-${itemId}" data-subreddit="${subreddit}" data-index="${index}" style="animation-delay: ${index * 0.05}s;">
                        <div class="title-column title-column-original">
                            <div class="title-column-label">Αρχικό</div>
                            <div class="title-text">${escapeHtml(original)}</div>
                        </div>
                        <div class="title-column title-column-rephrased">
                            <div class="title-column-label">Rephrased</div>
                            <div class="title-text editable-text" contenteditable="true" id="rephrased-text-${itemId}" data-subreddit="${subreddit}" data-index="${index}">${escapeHtml(rephrased)}</div>
                        </div>
                        <div class="title-item-actions">
                            <button class="btn btn-rephrase-again" data-subreddit="${subreddit}" data-index="${index}" title="Rephrase this title again">
                                🔄 Rephrase Again
                            </button>
                        </div>
                    </div>
                `;
            } else {
                // Show only original titles
                formattedText += `${index + 1}. ${original}\n\n`;
                
                html += `
                    <div class="title-item title-item-original-only">
                        <div class="title-column title-column-original">
                            <div class="title-column-label">Title</div>
                            <div class="title-text">${escapeHtml(original)}</div>
                        </div>
                    </div>
                `;
            }
        });
        
        html += `
                </div>
            </div>
        `;
    }
    
    currentResults = formattedText;
    resultsContainer.innerHTML = html;
    
    // Initialize rephrase again buttons if rephrased
    if (showRephrased) {
        initializeRephraseAgainButtons();
        initializeEditableTexts();
    }
    
    // Show collapse/expand buttons if there are results
    const resultsControls = document.getElementById('results-controls');
    if (Object.keys(data).length > 0) {
        if (resultsControls) resultsControls.style.display = 'flex';
    } else {
        if (resultsControls) resultsControls.style.display = 'none';
    }
    
    // Smooth scroll to results
    if (Object.keys(data).length > 0) {
        setTimeout(() => {
            resultsContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
    }
}

// Toggle group collapse/expand
function toggleGroup(groupId) {
    const content = document.getElementById(`${groupId}-content`);
    const header = document.querySelector(`[data-group-id="${groupId}"] .subreddit-group-header`);
    const icon = header.querySelector('.group-icon');
    
    if (content) {
        if (content.style.display === 'none') {
            content.style.display = 'grid';
            icon.textContent = '▼';
            header.classList.remove('collapsed');
        } else {
            content.style.display = 'none';
            icon.textContent = '▶';
            header.classList.add('collapsed');
        }
    }
}

// Make toggleGroup available globally
window.toggleGroup = toggleGroup;

// Collapse all groups
collapseAllBtn.addEventListener('click', () => {
    const groups = document.querySelectorAll('.subreddit-group');
    groups.forEach(group => {
        const groupId = group.getAttribute('data-group-id');
        const content = document.getElementById(`${groupId}-content`);
        const header = group.querySelector('.subreddit-group-header');
        const icon = header.querySelector('.group-icon');
        
        if (content && content.style.display !== 'none') {
            content.style.display = 'none';
            icon.textContent = '▶';
            header.classList.add('collapsed');
        }
    });
});

// Expand all groups
expandAllBtn.addEventListener('click', () => {
    const groups = document.querySelectorAll('.subreddit-group');
    groups.forEach(group => {
        const groupId = group.getAttribute('data-group-id');
        const content = document.getElementById(`${groupId}-content`);
        const header = group.querySelector('.subreddit-group-header');
        const icon = header.querySelector('.group-icon');
        
        if (content && content.style.display === 'none') {
            content.style.display = 'grid';
            icon.textContent = '▼';
            header.classList.remove('collapsed');
        }
    });
});

// Escape HTML to prevent XSS
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Save to file
saveBtn.addEventListener('click', () => {
    if (!currentResults) {
        alert('No results to save');
        return;
    }

    const blob = new Blob([currentResults], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'titles.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
});

// Save rephrased only
saveRephrasedBtn.addEventListener('click', () => {
    if (!isRephrased || !rephrasedData || Object.keys(rephrasedData).length === 0) {
        alert('Please rephrase titles first');
        return;
    }

    // Format rephrased texts only
    let rephrasedText = '';
    
    for (const [subreddit, titles] of Object.entries(rephrasedData)) {
        rephrasedText += `Ομαδική ${subreddit}:\n`;
        
        titles.forEach((titleItem) => {
            if (typeof titleItem === 'object' && titleItem.rephrased) {
                rephrasedText += `${titleItem.rephrased}\n`;
            }
        });
        
        rephrasedText += '\n';
    }

    if (!rephrasedText.trim()) {
        alert('No rephrased texts to save');
        return;
    }

    const blob = new Blob([rephrasedText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rephrased_titles.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
});

// Initialize rephrase again buttons after rendering
function initializeRephraseAgainButtons() {
    const buttons = document.querySelectorAll('.btn-rephrase-again');
    buttons.forEach(button => {
        button.addEventListener('click', function() {
            const subreddit = this.getAttribute('data-subreddit');
            const index = parseInt(this.getAttribute('data-index'));
            rephraseSingleTitle(subreddit, index);
        });
    });
}

// Initialize editable texts
function initializeEditableTexts(specificElement = null) {
    const editableTexts = specificElement ? [specificElement] : document.querySelectorAll('.editable-text');
    
    editableTexts.forEach(textElement => {
        // Check if element already has listeners (avoid duplicates)
        if (textElement.hasAttribute('data-editable-initialized')) {
            return;
        }
        
        // Mark as initialized
        textElement.setAttribute('data-editable-initialized', 'true');
        
        // Add event listeners
        textElement.addEventListener('focus', function() {
            this.classList.add('editing');
            this.style.outline = '2px solid #667eea';
            this.style.outlineOffset = '2px';
        });
        
        textElement.addEventListener('blur', function() {
            this.classList.remove('editing');
            this.style.outline = 'none';
            
            // Update rephrasedData
            const subreddit = this.getAttribute('data-subreddit');
            const index = parseInt(this.getAttribute('data-index'));
            const newText = this.textContent.trim();
            
            if (rephrasedData[subreddit] && rephrasedData[subreddit][index]) {
                rephrasedData[subreddit][index].rephrased = newText;
                updateCurrentResults();
            }
        });
        
        // Prevent Enter from creating new lines (optional - or allow it)
        textElement.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.blur();
            }
        });
    });
}

// Rephrase single title
async function rephraseSingleTitle(subreddit, index) {
    // Get the original text from rephrasedData
    if (!rephrasedData[subreddit] || !rephrasedData[subreddit][index]) {
        alert('Title not found');
        return;
    }
    
    const originalText = rephrasedData[subreddit][index].original;
    
    // Get the current style
    const rephraseStyle = rephraseStyleInput.value.trim();
    
    // Find the button using data attributes
    const button = document.querySelector(`button[data-subreddit="${subreddit}"][data-index="${index}"]`);
    if (!button) return;
    
    const itemId = `${subreddit}-${index}`;
    const rephrasedTextElement = document.getElementById(`rephrased-text-${itemId}`);
    
    // Show loading state
    button.disabled = true;
    button.textContent = '🔄 Rephrasing...';
    const originalRephrasedText = rephrasedTextElement.textContent;
    rephrasedTextElement.textContent = 'Rephrasing...';
    
    try {
        const response = await fetch('/api/rephrase-single', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                title: originalText,
                style: rephraseStyle || undefined
            })
        });

        // Check if response is JSON
        const contentType = response.headers.get('content-type');
        if (!contentType || !contentType.includes('application/json')) {
            const text = await response.text();
            console.error('Non-JSON response:', text.substring(0, 200));
            throw new Error(`Server returned non-JSON response: ${response.status} ${response.statusText}`);
        }

        if (!response.ok) {
            try {
                const error = await response.json();
                throw new Error(error.error || 'Failed to rephrase title');
            } catch (parseError) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
        }

        const result = await response.json();
        
        // Update the rephrased text with animation
        rephrasedTextElement.style.opacity = '0';
        setTimeout(() => {
            rephrasedTextElement.textContent = result.rephrased;
            rephrasedTextElement.style.transition = 'opacity 0.3s ease';
            rephrasedTextElement.style.opacity = '1';
            
            // Make sure it's still editable
            rephrasedTextElement.setAttribute('contenteditable', 'true');
            rephrasedTextElement.classList.add('editable-text');
            rephrasedTextElement.removeAttribute('data-editable-initialized');
            
            // Re-initialize editable functionality for this specific element
            initializeEditableTexts(rephrasedTextElement);
        }, 100);
        
        // Update rephrasedData
        if (rephrasedData[subreddit] && rephrasedData[subreddit][index]) {
            rephrasedData[subreddit][index].rephrased = result.rephrased;
        }
        
        // Update currentResults for save
        updateCurrentResults();
        
    } catch (error) {
        console.error('Error rephrasing single title:', error);
        rephrasedTextElement.textContent = originalRephrasedText; // Restore original
        alert(`Error: ${error.message}`);
    } finally {
        button.disabled = false;
        button.textContent = '🔄 Rephrase Again';
    }
}


// Update currentResults after single rephrase
function updateCurrentResults() {
    let formattedText = '';
    
    for (const [subreddit, titles] of Object.entries(rephrasedData)) {
        formattedText += `Ομαδική ${subreddit}:\n`;
        
        titles.forEach((titleItem, index) => {
            const original = titleItem.original;
            const rephrased = titleItem.rephrased;
            formattedText += `${index + 1}. ${original}\n   → ${rephrased}\n\n`;
        });
    }
    
    currentResults = formattedText;
}

// Back to top button
backToTopBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
});

// Show/hide back to top button on scroll
window.addEventListener('scroll', () => {
    if (window.scrollY > 300) {
        backToTopBtn.style.display = 'block';
    } else {
        backToTopBtn.style.display = 'none';
    }
});

// Theme toggle
function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('data-theme', savedTheme);
    updateThemeIcon(savedTheme);
}

function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    updateThemeIcon(newTheme);
}

function updateThemeIcon(theme) {
    const icon = themeToggle.querySelector('.theme-icon');
    if (icon) {
        icon.textContent = theme === 'dark' ? '☀️' : '🌙';
    }
}

themeToggle.addEventListener('click', toggleTheme);

// Initialize theme on load
initTheme();

// Initialize
updateSubredditList();


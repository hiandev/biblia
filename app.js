// --- 1. ESTADO GLOBAL ---
let bibleData = []; // Começa vazio e será preenchido via fetch
const state = {
    theme: localStorage.getItem('theme') || 'light',
    fontSize: localStorage.getItem('fontSize') || 'medium',
    favorites: JSON.parse(localStorage.getItem('favorites')) || [],
    lastRead: JSON.parse(localStorage.getItem('lastRead')) || null
};

// --- 2. UTILITÁRIOS ---
const $ = (selector) => document.querySelector(selector);

const saveState = () => {
    localStorage.setItem('theme', state.theme);
    localStorage.setItem('fontSize', state.fontSize);
    localStorage.setItem('favorites', JSON.stringify(state.favorites));
    localStorage.setItem('lastRead', JSON.stringify(state.lastRead));
};

const applyTheme = () => {
    document.documentElement.setAttribute('data-theme', state.theme);
    $('#btn-theme').textContent = state.theme === 'light' ? '🌙' : '☀️';
    const sizes = { small: '14px', medium: '18px', large: '22px' };
    document.documentElement.style.setProperty('--font-size', sizes[state.fontSize]);
};

// --- 3. CARREGAMENTO DOS DADOS (NOVO) ---
async function loadBible() {
    const app = $('#app');
    app.innerHTML = '<div class="loading">📖 Carregando Bíblia Completa...</div>';

    try {
        const response = await fetch('./biblia.json');
        if (!response.ok) throw new Error("Erro ao carregar arquivo");
        bibleData = await response.json();
        
        // Remove tela de loading e inicia
        router();
    } catch (error) {
        app.innerHTML = `<div class="error">Erro: Não foi possível carregar a Bíblia.<br>Verifique se o arquivo <b>biblia.json</b> está na pasta.<br><small>${error.message}</small></div>`;
    }
}

// --- 4. ROTEAMENTO ---
const router = () => {
    // Se a bíblia não carregou ainda, não faz nada
    if (bibleData.length === 0) return;

    const hash = window.location.hash || '#home';
    const app = $('#app');
    const headerTitle = $('#header-title');
    const btnBack = $('#btn-back');

    // Reset UI
    app.innerHTML = '';
    btnBack.classList.remove('hidden');
    btnBack.onclick = () => window.history.back();

    // Lógica de Rotas
    if (hash === '#home') {
        btnBack.classList.add('hidden');
        headerTitle.textContent = "Bíblia Online";
        renderHome(app);
    } 
    else if (hash === '#search') {
        headerTitle.textContent = "Buscar";
        renderSearch(app);
    }
    else if (hash === '#favorites') {
        headerTitle.textContent = "Meus Favoritos";
        renderFavorites(app);
    }
    else if (hash.startsWith('#read')) {
        // Formato esperado: #read/abbrev/capitulo (Ex: #read/gn/1)
        const [_, bookAbbrev, chapterNum] = hash.split('/');
        renderReader(app, bookAbbrev, parseInt(chapterNum));
    }
};

// --- 5. RENDERIZAÇÃO ---

function renderHome(container) {
    let html = `<div class="search-box" onclick="window.location.hash='#search'">🔍 Buscar versículo...</div>`;

    if (state.lastRead) {
        html += `
            <div class="card highlight-card" onclick="window.location.hash='#read/${state.lastRead.bookId}/${state.lastRead.chapter}'">
                <h3>📖 Continuar Lendo</h3>
                <p>${state.lastRead.bookName} - Cap. ${state.lastRead.chapter}</p>
            </div>
        `;
    }

    html += `<h3>Velho e Novo Testamento</h3><div class="books-grid">`;
    
    // Lista todos os livros
    bibleData.forEach(book => {
        html += `
            <button class="book-btn" onclick="window.location.hash='#read/${book.abbrev}/1'">
                ${book.name}
            </button>
        `;
    });
    html += `</div>`;
    container.innerHTML = html;
}

function renderReader(container, bookAbbrev, chapterNum) {
    // Busca o livro pela abreviação (gn, ex, mt...)
    const book = bibleData.find(b => b.abbrev === bookAbbrev);
    if (!book) return container.innerHTML = "<p>Livro não encontrado.</p>";
    
    // O array de capítulos começa no índice 0 (capítulo 1 é índice 0)
    const versesArray = book.chapters[chapterNum - 1];
    if (!versesArray) return container.innerHTML = "<p>Capítulo não encontrado.</p>";

    $('#header-title').textContent = `${book.name} ${chapterNum}`;
    state.lastRead = { bookId: book.abbrev, bookName: book.name, chapter: chapterNum };
    saveState();

    // Navegação de capítulos
    const prevCap = chapterNum > 1 ? chapterNum - 1 : null;
    const nextCap = chapterNum < book.chapters.length ? chapterNum + 1 : null;

    let html = `<div class="reader-content">`;
    
    // Renderiza versículos (String simples no JSON novo)
    html += versesArray.map((text, index) => {
        const verseNum = index + 1;
        const isFav = state.favorites.some(f => f.bookId === bookAbbrev && f.chapter === chapterNum && f.verse === verseNum);
        
        // Escapar aspas simples para não quebrar o HTML do onclick
        const safeText = text.replace(/'/g, "&apos;").replace(/"/g, "&quot;");

        return `
            <div class="verse-item ${isFav ? 'highlighted' : ''}" id="v-${verseNum}">
                <span class="verse-num">${verseNum}</span>
                <p class="verse-text">${text}</p>
                <div class="verse-actions">
                    <button onclick="toggleFavorite('${bookAbbrev}', '${book.name}', ${chapterNum}, ${verseNum}, '${safeText}')">
                        ${isFav ? '★' : '☆'}
                    </button>
                </div>
            </div>
        `;
    }).join('');

    // Botões Próximo/Anterior
    html += `<div class="chapter-nav">`;
    if(prevCap) html += `<button class="btn-nav" onclick="window.location.hash='#read/${bookAbbrev}/${prevCap}'">Anterior</button>`;
    if(nextCap) html += `<button class="btn-nav" onclick="window.location.hash='#read/${bookAbbrev}/${nextCap}'">Próximo</button>`;
    html += `</div></div>`;

    container.innerHTML = html;
    window.scrollTo(0,0);
}

function renderSearch(container) {
    container.innerHTML = `
        <input type="text" id="searchInput" class="search-box" placeholder="Digite ex: Amor, Luz...">
        <div id="searchResults" class="results-list"></div>
    `;
    
    const input = $('#searchInput');
    input.focus();
    
    // Debounce para não travar enquanto digita
    let timeout;
    input.onkeyup = (e) => {
        clearTimeout(timeout);
        timeout = setTimeout(() => {
            const term = e.target.value.toLowerCase();
            if(term.length < 3) return;
            
            const results = [];
            let count = 0;

            // Busca Otimizada (Para ao encontrar 50 resultados para não travar)
            searchLoop:
            for (const book of bibleData) {
                for (let cIndex = 0; cIndex < book.chapters.length; cIndex++) {
                    const verses = book.chapters[cIndex];
                    for (let vIndex = 0; vIndex < verses.length; vIndex++) {
                        if (verses[vIndex].toLowerCase().includes(term)) {
                            results.push({ 
                                bookName: book.name, 
                                bookId: book.abbrev, 
                                chapter: cIndex + 1, 
                                verse: vIndex + 1, 
                                text: verses[vIndex] 
                            });
                            count++;
                            if(count >= 50) break searchLoop;
                        }
                    }
                }
            }

            const html = results.map(r => `
                <div class="card" onclick="window.location.hash='#read/${r.bookId}/${r.chapter}'">
                    <h4>${r.bookName} ${r.chapter}:${r.verse}</h4>
                    <p>${r.text}</p>
                </div>
            `).join('');
            
            $('#searchResults').innerHTML = results.length 
                ? `<p class="search-meta">${count} resultados encontrados (limite 50)</p>` + html 
                : '<p>Nada encontrado.</p>';
        }, 300); // Espera 300ms após parar de digitar
    };
}

function renderFavorites(container) {
    if (state.favorites.length === 0) return container.innerHTML = "<div class='container'><p>Sem favoritos.</p></div>";
    
    const html = state.favorites.map(f => `
        <div class="card" onclick="window.location.hash='#read/${f.bookId}/${f.chapter}'">
            <h4>${f.bookName} ${f.chapter}:${f.verse}</h4>
            <p>"${f.text}"</p>
            <small style="color: #666">Toque para ler no contexto</small>
        </div>
    `).join('');
    container.innerHTML = `<div class="container">${html}</div>`;
}

// --- 6. AÇÕES GLOBAIS ---
window.toggleFavorite = (bookId, bookName, chapter, verse, text) => {
    // Decodifica HTML entities se necessário
    const existingIndex = state.favorites.findIndex(f => f.bookId === bookId && f.chapter === chapter && f.verse === verse);
    
    if (existingIndex > -1) {
        state.favorites.splice(existingIndex, 1);
    } else {
        state.favorites.push({ bookId, bookName, chapter, verse, text, date: new Date() });
    }
    saveState();
    
    // Atualiza visualmente o botão sem recarregar tudo
    const btn = document.activeElement; 
    if(btn) btn.innerHTML = existingIndex > -1 ? '☆' : '★';
    
    // Se estiver lendo, destaca a linha
    const row = document.getElementById(`v-${verse}`);
    if(row) row.classList.toggle('highlighted');
};

// --- 7. INICIALIZAÇÃO ---
window.addEventListener('hashchange', router);
window.addEventListener('load', () => {
    applyTheme();
    loadBible(); // Inicia o download do JSON
});

// Event Listeners Header
$('#btn-theme').onclick = () => {
    state.theme = state.theme === 'light' ? 'dark' : 'light';
    applyTheme();
    saveState();
};
$('#btn-font').onclick = () => {
    const sizes = ['small', 'medium', 'large'];
    const currentIdx = sizes.indexOf(state.fontSize);
    state.fontSize = sizes[(currentIdx + 1) % sizes.length];
    applyTheme();
    saveState();
};

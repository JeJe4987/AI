marked.setOptions({
    breaks: true,
    highlight: function (code, lang) {
        const language = hljs.getLanguage(lang) ? lang : 'plaintext';
        return hljs.highlight(code, { language }).value;
    }
});

let currentImageBase64 = null;
let currentImageMimeType = null;
let synth = window.speechSynthesis; 
let abortController = null;

// INIT
window.onload = function() {
    // FITUR BARU: Membaca Tema Terang/Gelap
    const savedTheme = localStorage.getItem('ryai_theme') || 'dark';
    if (savedTheme === 'light') {
        document.body.classList.add('light-mode');
        document.getElementById('theme-btn').innerHTML = '<i data-lucide="moon" id="theme-icon"></i>';
    }

    const savedKey = localStorage.getItem('groq_api_key');
    if (savedKey) {
        document.getElementById('setup-screen').style.display = 'none';
        document.getElementById('chat-screen').style.display = 'flex';
        loadChatHistory();
    } else {
        document.getElementById('welcome-modal').style.display = 'flex';
    }

    const savedDraft = localStorage.getItem('ryai_draft');
    if(savedDraft) {
        const inputEl = document.getElementById('user-input');
        inputEl.value = savedDraft;
        adjustTextareaHeight(inputEl);
    }

    const chatBox = document.getElementById('chat-box');
    chatBox.addEventListener('scroll', () => {
        const btn = document.getElementById('scroll-bottom-btn');
        if (chatBox.scrollHeight - chatBox.scrollTop - chatBox.clientHeight > 150) {
            btn.style.display = 'flex';
        } else {
            btn.style.display = 'none';
        }
    });
};

// FITUR BARU: LOGIKA GANTI TEMA
function toggleTheme() {
    const body = document.body;
    body.classList.toggle('light-mode');
    const isLight = body.classList.contains('light-mode');
    localStorage.setItem('ryai_theme', isLight ? 'light' : 'dark');
    
    const themeBtn = document.getElementById('theme-btn');
    themeBtn.innerHTML = isLight ? '<i data-lucide="moon" id="theme-icon"></i>' : '<i data-lucide="sun" id="theme-icon"></i>';
    if(window.lucide) lucide.createIcons();
}

// --- MODAL POPUP ---
function closeWelcome() { document.getElementById('welcome-modal').style.display = 'none'; }
function showCustomAlert(title, message) {
    document.getElementById('alert-title').innerText = title;
    document.getElementById('alert-message').innerText = message;
    document.getElementById('custom-alert-modal').style.display = 'flex';
}
function closeCustomAlert() { document.getElementById('custom-alert-modal').style.display = 'none'; }
function showCustomConfirm() { document.getElementById('custom-confirm-modal').style.display = 'flex'; }
function closeCustomConfirm() { document.getElementById('custom-confirm-modal').style.display = 'none'; }
function executeLogout() {
    localStorage.removeItem('groq_api_key');
    localStorage.removeItem('ryai_history'); 
    localStorage.removeItem('ryai_draft');
    location.reload(); 
}
function closeLightbox() { document.getElementById('lightbox-overlay').style.display = 'none'; }

// --- SETUP API ---
function saveApiKey() {
    const key = document.getElementById('api-key-input').value.trim();
    if (!key.startsWith("gsk_") || key.length < 20) {
        showCustomAlert("Akses Ditolak", "API Key tidak valid. Pastikan formatnya benar dan diawali dengan 'gsk_'.");
        return;
    }
    localStorage.setItem('groq_api_key', key);
    document.getElementById('setup-screen').style.display = 'none';
    document.getElementById('chat-screen').style.display = 'flex';
    loadChatHistory();
}

// --- FITUR CHAT ---
function startNewChat() {
    localStorage.removeItem('ryai_history'); 
    document.getElementById('chat-box').innerHTML = ''; 
    loadChatHistory(); 
}

function exportChat() {
    const history = JSON.parse(localStorage.getItem('ryai_history')) || [];
    if(history.length === 0) return showCustomAlert("Informasi", "Belum ada chat untuk diekspor.");
    let textContent = "=== DOKUMEN RYAI (Dikembangkan oleh JEPRY - @jepp_65) ===\n\n";
    history.forEach(chat => { textContent += `[${chat.role.toUpperCase()} | ${chat.time || ''}]\n${chat.text}\n\n`; });
    const blob = new Blob([textContent], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `RyAI_Chat_${new Date().toISOString().slice(0,10)}.txt`;
    a.click();
}

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition;
let isRecording = false;

if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.lang = 'id-ID';
    recognition.continuous = false;
    recognition.onresult = function(event) {
        const transcript = event.results[0][0].transcript;
        const input = document.getElementById('user-input');
        input.value += (input.value ? " " : "") + transcript;
        localStorage.setItem('ryai_draft', input.value); 
        adjustTextareaHeight(input);
        toggleVoice(); 
    };
    recognition.onerror = function() { toggleVoice(); };
}

function toggleVoice() {
    if (!SpeechRecognition) return showCustomAlert("Tidak Didukung", "Browser tidak mendukung input suara.");
    const btn = document.getElementById('voice-btn');
    if (!isRecording) {
        recognition.start();
        btn.classList.add('voice-on');
        isRecording = true;
    } else {
        recognition.stop();
        btn.classList.remove('voice-on');
        isRecording = false;
    }
}

function speakText(btn, text) {
    if (synth.speaking) {
        synth.cancel();
        btn.innerHTML = `<i data-lucide="volume-2" style="width:14px;height:14px;"></i> Baca`;
        if(window.lucide) lucide.createIcons();
        return;
    }
    const cleanText = text.replace(/[*_#`]/g, '').replace(/\$\$.*?\$\$/g, 'rumus matematika').replace(/\$.*?\$/g, 'rumus');
    const utterThis = new SpeechSynthesisUtterance(cleanText);
    utterThis.lang = 'id-ID';
    utterThis.onend = function() {
        btn.innerHTML = `<i data-lucide="volume-2" style="width:14px;height:14px;"></i> Baca`;
        if(window.lucide) lucide.createIcons();
    }
    btn.innerHTML = `<i data-lucide="square" style="width:14px;height:14px;color:#f28b82;"></i> Stop`;
    if(window.lucide) lucide.createIcons();
    synth.speak(utterThis);
}

const tx = document.getElementById('user-input');
if(tx) {
    tx.addEventListener("input", function() { 
        adjustTextareaHeight(this); 
        localStorage.setItem('ryai_draft', this.value);
    });
}

function adjustTextareaHeight(el) {
    el.style.height = '24px';
    el.style.height = Math.min(el.scrollHeight, 150) + "px";
}

function handleEnter(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault(); 
        sendMessage();
    }
}

function handleImageUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    if(file.size > 2 * 1024 * 1024) return showCustomAlert("File Terlalu Besar", "Ukuran maksimal adalah 2MB.");
    const reader = new FileReader();
    reader.onload = function(e) {
        currentImageBase64 = e.target.result.split(',')[1];
        currentImageMimeType = file.type;
        document.getElementById('image-preview').src = e.target.result;
        document.getElementById('image-preview-container').style.display = 'flex';
    };
    reader.readAsDataURL(file);
}

function removeImage() {
    currentImageBase64 = null;
    currentImageMimeType = null;
    document.getElementById('file-upload').value = "";
    document.getElementById('image-preview-container').style.display = 'none';
}

function usePrompt(text) {
    const input = document.getElementById('user-input');
    input.value = text;
    localStorage.setItem('ryai_draft', text);
    adjustTextareaHeight(input);
    input.focus();
}

function loadChatHistory() {
    const history = JSON.parse(localStorage.getItem('ryai_history')) || [];
    const chatBox = document.getElementById('chat-box');
    chatBox.innerHTML = ''; 
    
    if (history.length === 0) {
        const welcomeHtml = `
            <p>Halo! Aku Rey. Ada yang bisa aku bantu hari ini?</p>
            <div class="quick-prompts">
                <button class="prompt-chip" onclick="usePrompt('Bantu aku menulis kode untuk program...')"><i data-lucide="code"></i> Tulis Kode</button>
                <button class="prompt-chip" onclick="usePrompt('Jelaskan secara sederhana tentang konsep...')"><i data-lucide="book-open"></i> Jelaskan Konsep</button>
                <button class="prompt-chip" onclick="usePrompt('Tolong selesaikan rumus matematika berikut: ')"><i data-lucide="calculator"></i> Pecahkan Rumus</button>
            </div>
        `;
        appendRawHTMLMessage('ai', welcomeHtml, new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}));
    } else {
        history.forEach(chat => {
            const timeStr = chat.time || '';
            if(chat.base64 || chat.hasImage) appendRawHTMLMessage('user', `<img src="data:${chat.mime || 'image/jpeg'};base64,${chat.base64 || ''}" class="chat-image" alt="User Image"><br>` + chat.text, timeStr);
            else {
                if (chat.role === 'user') appendRawHTMLMessage('user', chat.text.replace(/\n/g, '<br>'), timeStr, chat.text);
                else appendMessage('ai', chat.text, timeStr);
            }
        });
    }
}

function saveToHistory(role, text, base64 = null, mime = null) {
    let history = JSON.parse(localStorage.getItem('ryai_history')) || [];
    const timeStr = new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
    history.push({ role: role, text: text, base64: base64, mime: mime, time: timeStr });
    
    if(history.length > 30) history = history.slice(-30);
    let imgCount = 0;
    for(let i = history.length - 1; i >= 0; i--) {
        if(history[i].base64) {
            imgCount++;
            if(imgCount > 1) { history[i].hasImage = true; delete history[i].base64; delete history[i].mime; }
        }
    }
    localStorage.setItem('ryai_history', JSON.stringify(history));
}

function stopGeneration() {
    if(abortController) {
        abortController.abort();
        removeTypingIndicator();
        document.getElementById('user-input').disabled = false;
        document.getElementById('send-btn').style.display = 'flex';
        document.getElementById('stop-btn').style.display = 'none';
        appendMessage('ai', "*(Proses dihentikan oleh pengguna)*", new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}));
    }
}

async function sendMessage() {
    const inputElement = document.getElementById('user-input');
    const sendButton = document.getElementById('send-btn');
    const stopButton = document.getElementById('stop-btn');
    const modeSelector = document.getElementById('ai-mode');
    const message = inputElement.value.trim();
    
    if (message === "" && !currentImageBase64) return;

    localStorage.removeItem('ryai_draft');

    inputElement.disabled = true;
    sendButton.style.display = 'none';
    stopButton.style.display = 'flex';

    const timeNow = new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
    
    let userDisplayMsg = message.replace(/\n/g, '<br>');
    if(currentImageBase64) {
        userDisplayMsg = `<img src="data:${currentImageMimeType};base64,${currentImageBase64}" class="chat-image"><br>` + userDisplayMsg;
    }
    
    appendRawHTMLMessage('user', userDisplayMsg, timeNow, message);
    saveToHistory('user', message, currentImageBase64, currentImageMimeType);
    
    inputElement.value = ''; 
    inputElement.style.height = '24px';
    
    const imageToSend = currentImageBase64;
    const mimeToSend = currentImageMimeType;
    removeImage();

    showTypingIndicator();

    const selectedModeValue = modeSelector.value;
    const useVisionModel = (imageToSend !== null);
    const selectedModel = useVisionModel ? "meta-llama/llama-4-scout-17b-16e-instruct" : "llama-3.3-70b-versatile";

    // PERBAIKAN: LARANGAN KERAS MENYEBUT NAMA
    const baseIdentity = "Nama sistemmu adalah RyAI, dengan nama panggilan 'Rey'. JANGAN PERNAH menyebutkan namamu atau memperkenalkan diri di balasanmu, KECUALI pengguna benar-benar bertanya 'siapa namamu?'. Langsung saja jawab inti dari pesan pengguna dengan natural. Kamu dikembangkan oleh Jepry (@jepp_65). ";
    const mathRule = "ATURAN MATEMATIKA: Semua teks rumus matematika acak WAJIB dirender ulang jadi format LaTeX dibungkus $$ atau $.";

    let systemPrompt = "";
    if (selectedModeValue === "kode") systemPrompt = baseIdentity + "Kamu ahli pemrograman. Jawab ringkas dan berikan kode Markdown. " + mathRule;
    else if (selectedModeValue === "kritis") systemPrompt = baseIdentity + "Kamu asisten analitis. Analisis pertanyaan secara detail. " + mathRule;
    else systemPrompt = baseIdentity + "Kamu asisten AI yang cerdas, santai, dan pengertian. 1. Jawab senatural mungkin, langsung ke tujuan. 2. Jawab seefektif mungkin. 3. " + mathRule + " 4. Ingat konteks sebelumnya.";

    let messagesPayload = [{ role: "system", content: systemPrompt }];
    const history = JSON.parse(localStorage.getItem('ryai_history')) || [];
    
    const historyToSend = history.slice(0, -1);
    historyToSend.forEach(chat => {
        if (useVisionModel && chat.base64) {
            messagesPayload.push({
                role: chat.role === 'user' ? 'user' : 'assistant',
                content: [
                    { type: "text", text: chat.text || "Gambar terlampir." },
                    { type: "image_url", image_url: { url: `data:${chat.mime};base64,${chat.base64}` } }
                ]
            });
        } else {
            let txt = chat.text;
            if (chat.base64 || chat.hasImage) txt = "[Gambar yang merujuk pada: " + txt + "] ";
            messagesPayload.push({
                role: chat.role === 'user' ? 'user' : 'assistant',
                content: txt
            });
        }
    });

    if (imageToSend) {
        messagesPayload.push({
            role: "user",
            content: [
                { type: "text", text: message || "Apa ini?" },
                { type: "image_url", image_url: { url: `data:${mimeToSend};base64,${imageToSend}` } }
            ]
        });
    } else {
        messagesPayload.push({ role: "user", content: message });
    }

    const apiKey = localStorage.getItem('groq_api_key');
    const apiUrl = "https://api.groq.com/openai/v1/chat/completions";

    abortController = new AbortController();
    
    try {
        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
            body: JSON.stringify({ model: selectedModel, messages: messagesPayload, temperature: 0.6 }),
            signal: abortController.signal
        });

        const data = await response.json();
        removeTypingIndicator();

        if (data.error) throw new Error(data.error.message);

        if (data.choices && data.choices.length > 0) {
            const aiReply = data.choices[0].message.content;
            const replyTime = new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
            appendMessage('ai', aiReply, replyTime);
            saveToHistory('ai', aiReply); 
        }
    } catch (error) {
        if (error.name === 'AbortError') {
            console.log('Request dibatalkan user');
        } else {
            removeTypingIndicator();
            appendMessage('ai', `Sistem mengalami kendala: ${error.message}`, new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}));
        }
    } finally {
        inputElement.disabled = false;
        stopButton.style.display = 'none';
        sendButton.style.display = 'flex';
        abortController = null;
        if(!imageToSend) inputElement.focus();
    }
}

function appendRawHTMLMessage(role, htmlContent, time = '', rawText = '') {
    const chatBox = document.getElementById('chat-box');
    const containerDiv = document.createElement('div');
    containerDiv.className = role === 'user' ? 'message-container user-msg-container' : 'message-container ai-msg-container';
    
    const messageDiv = document.createElement('div');
    messageDiv.className = role === 'user' ? 'message user-message' : 'message ai-message';
    messageDiv.innerHTML = htmlContent;

    if (role === 'user' && rawText) {
        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'msg-actions';
        const reuseBtn = document.createElement('button');
        reuseBtn.className = 'btn-msg-action';
        reuseBtn.innerHTML = '<i data-lucide="edit-3" style="width:14px;height:14px;"></i> Edit';
        reuseBtn.title = 'Gunakan teks ini lagi di kotak input';
        reuseBtn.onclick = function() { usePrompt(rawText); };
        actionsDiv.appendChild(reuseBtn);
        messageDiv.appendChild(actionsDiv);
    }
    
    containerDiv.appendChild(messageDiv);

    if (time) {
        const timeDiv = document.createElement('div');
        timeDiv.className = 'msg-time';
        timeDiv.innerText = time;
        containerDiv.appendChild(timeDiv);
    }
    
    chatBox.appendChild(containerDiv);
    
    setTimeout(() => {
        containerDiv.querySelectorAll('.chat-image').forEach(img => {
            img.onclick = function() {
                document.getElementById('lightbox-img').src = this.src;
                document.getElementById('lightbox-overlay').style.display = 'flex';
            };
        });

        if (window.renderMathInElement) {
            renderMathInElement(messageDiv, {
                delimiters: [ {left: '$$', right: '$$', display: true}, {left: '$', right: '$', display: false}, {left: '\\(', right: '\\)', display: false}, {left: '\\[', right: '\\]', display: true} ], throwOnError: false
            });
        }
        if(window.lucide) lucide.createIcons();
    }, 50);

    scrollToBottom();
}

function appendMessage(role, text, time = '') {
    const chatBox = document.getElementById('chat-box');
    const containerDiv = document.createElement('div');
    containerDiv.className = role === 'user' ? 'message-container user-msg-container' : 'message-container ai-msg-container';

    const messageDiv = document.createElement('div');
    messageDiv.className = role === 'user' ? 'message user-message' : 'message ai-message';
    
    if (role === 'ai') {
        messageDiv.innerHTML = marked.parse(text);
        
        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'msg-actions';
        const readBtn = document.createElement('button');
        readBtn.className = 'btn-msg-action';
        readBtn.innerHTML = '<i data-lucide="volume-2" style="width:14px;height:14px;"></i> Baca';
        readBtn.onclick = function() { speakText(this, text); };
        actionsDiv.appendChild(readBtn);
        messageDiv.appendChild(actionsDiv);
    } else {
        messageDiv.innerHTML = text.replace(/\n/g, '<br>');
    }
    
    containerDiv.appendChild(messageDiv);

    if (time) {
        const timeDiv = document.createElement('div');
        timeDiv.className = 'msg-time';
        timeDiv.innerText = time;
        containerDiv.appendChild(timeDiv);
    }

    chatBox.appendChild(containerDiv);
    
    setTimeout(() => {
        if (role === 'ai') {
            messageDiv.querySelectorAll('pre').forEach((preBlock) => {
                const codeBlock = preBlock.querySelector('code');
                if(codeBlock) {
                    hljs.highlightElement(codeBlock);
                    const copyBtn = document.createElement('button');
                    copyBtn.className = 'copy-btn';
                    copyBtn.innerHTML = '<i data-lucide="copy" style="width:14px;height:14px;"></i> Salin';
                    copyBtn.onclick = function() {
                        navigator.clipboard.writeText(codeBlock.innerText);
                        copyBtn.innerHTML = '<i data-lucide="check" style="width:14px;height:14px;color:#10b981;"></i> Tersalin';
                        setTimeout(() => { copyBtn.innerHTML = '<i data-lucide="copy" style="width:14px;height:14px;"></i> Salin'; if(window.lucide) lucide.createIcons(); }, 2000);
                    };
                    preBlock.appendChild(copyBtn);
                }
            });
        }
        if (window.renderMathInElement) {
            renderMathInElement(messageDiv, {
                delimiters: [ {left: '$$', right: '$$', display: true}, {left: '$', right: '$', display: false}, {left: '\\(', right: '\\)', display: false}, {left: '\\[', right: '\\]', display: true} ], throwOnError: false
            });
        }
        if(window.lucide) lucide.createIcons();
    }, 50); 
    
    scrollToBottom();
}

function showTypingIndicator() {
    const chatBox = document.getElementById('chat-box');
    const indicatorDiv = document.createElement('div');
    indicatorDiv.id = 'typing-indicator';
    indicatorDiv.className = 'message-container ai-msg-container';
    indicatorDiv.innerHTML = '<div class="message ai-message"><i>Sedang memproses...</i></div>';
    chatBox.appendChild(indicatorDiv);
    scrollToBottom();
}

function removeTypingIndicator() {
    const indicator = document.getElementById('typing-indicator');
    if (indicator) indicator.remove();
}

function scrollToBottom() {
    const chatBox = document.getElementById('chat-box');
    chatBox.scrollTo({ top: chatBox.scrollHeight, behavior: 'smooth' });
}
document.addEventListener('DOMContentLoaded', () => {
    const messageInput = document.getElementById('message-input');
    const sendBtn = document.getElementById('send-btn');
    const stopBtn = document.getElementById('stop-btn');
    const scrollBottomBtn = document.getElementById('scroll-bottom-btn');
    const messagesContainer = document.getElementById('messages');
    const chatContainer = document.getElementById('chat-container');
    const welcomeScreen = document.getElementById('welcome-screen');
    const apiKeyInput = document.getElementById('api-key-input');
    const modelSelect = document.getElementById('model-select');
    const temperatureSlider = document.getElementById('temperature');
    const tempValDisplay = document.getElementById('temp-val');
    const systemPromptInput = document.getElementById('system-prompt');
    const newChatBtn = document.getElementById('new-chat-btn');
    const exportMdBtn = document.getElementById('export-md-btn');
    const exportPdfBtn = document.getElementById('export-pdf-btn');
    const toggleSidebarBtn = document.getElementById('toggle-sidebar');
    const sidebar = document.getElementById('sidebar');
    const webSearchCheckbox = document.getElementById('web-search');
    const autoTuneCheckbox = document.getElementById('auto-tune-checkbox');
    const historyList = document.getElementById('history-list');
    const validateKeyBtn = document.getElementById('validate-key-btn');
    const keyValidationStatus = document.getElementById('key-validation-status');
    const ttsToggle = document.getElementById('tts-toggle');
    const micBtn = document.getElementById('mic-btn');

    const fileUpload = document.getElementById('file-upload');
    const previewContainer = document.getElementById('image-preview-container');
    const previewImage = document.getElementById('image-preview-image');
    const previewAudio = document.getElementById('audio-preview-element');
    const removeImageBtn = document.getElementById('remove-image-btn');

    let chatHistory = [];
    let isGenerating = false;
    let currentChatId = null;
    let attachedFile = null;
    let abortController = null;

    // Load Settings (with automatic migration from pintya_* keys if present)
    const keysToMigrate = ['api_key', 'model', 'temperature', 'system_prompt', 'web_search', 'auto_tune', 'tts'];
    keysToMigrate.forEach(key => {
        const oldVal = localStorage.getItem(`pintya_${key}`);
        if (oldVal !== null && localStorage.getItem(`botesh_${key}`) === null) {
            localStorage.setItem(`botesh_${key}`, oldVal);
        }
    });

    if (localStorage.getItem('botesh_api_key')) apiKeyInput.value = localStorage.getItem('botesh_api_key');
    if (localStorage.getItem('botesh_model')) modelSelect.value = localStorage.getItem('botesh_model');
    if (localStorage.getItem('botesh_temperature')) {
        temperatureSlider.value = localStorage.getItem('botesh_temperature');
        tempValDisplay.textContent = temperatureSlider.value;
    }
    if (localStorage.getItem('botesh_system_prompt')) systemPromptInput.value = localStorage.getItem('botesh_system_prompt');
    if (localStorage.getItem('botesh_web_search') !== null) webSearchCheckbox.checked = localStorage.getItem('botesh_web_search') === 'true';
    if (localStorage.getItem('botesh_auto_tune') !== null) autoTuneCheckbox.checked = localStorage.getItem('botesh_auto_tune') === 'true';
    if (localStorage.getItem('botesh_tts') !== null) ttsToggle.checked = localStorage.getItem('botesh_tts') === 'true';

    const saveSettings = () => {
        localStorage.setItem('botesh_api_key', apiKeyInput.value);
        localStorage.setItem('botesh_model', modelSelect.value);
        localStorage.setItem('botesh_temperature', temperatureSlider.value);
        localStorage.setItem('botesh_system_prompt', systemPromptInput.value);
        localStorage.setItem('botesh_web_search', webSearchCheckbox.checked);
        localStorage.setItem('botesh_auto_tune', autoTuneCheckbox.checked);
        localStorage.setItem('botesh_tts', ttsToggle.checked);
    };

    apiKeyInput.addEventListener('input', saveSettings);
    modelSelect.addEventListener('change', saveSettings);
    systemPromptInput.addEventListener('input', saveSettings);
    webSearchCheckbox.addEventListener('change', saveSettings);
    autoTuneCheckbox.addEventListener('change', saveSettings);
    ttsToggle.addEventListener('change', saveSettings);
    temperatureSlider.addEventListener('input', (e) => {
        tempValDisplay.textContent = e.target.value;
        saveSettings();
    });

    if (validateKeyBtn) {
        validateKeyBtn.addEventListener('click', async () => {
            const key = apiKeyInput.value.trim();
            if (!key) {
                keyValidationStatus.style.display = 'block';
                keyValidationStatus.style.color = '#ff5555';
                keyValidationStatus.textContent = 'Please enter an API key first.';
                return;
            }
            
            validateKeyBtn.disabled = true;
            validateKeyBtn.textContent = '...';
            keyValidationStatus.style.display = 'block';
            keyValidationStatus.style.color = 'var(--text-secondary)';
            keyValidationStatus.textContent = 'Validating...';

            try {
                const res = await fetch('/api/validate_key', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ api_key: key })
                });
                const data = await res.json();
                
                if (data.valid) {
                    keyValidationStatus.style.color = '#10a37f';
                    keyValidationStatus.textContent = '✅ API Key is Valid';
                    saveSettings();
                } else {
                    keyValidationStatus.style.color = '#ff5555';
                    keyValidationStatus.textContent = '❌ Invalid key: ' + (data.error || 'Unknown error');
                }
            } catch (e) {
                keyValidationStatus.style.color = '#ff5555';
                keyValidationStatus.textContent = '❌ Connection Error';
            } finally {
                validateKeyBtn.disabled = false;
                validateKeyBtn.textContent = 'Verify';
            }
        });
    }

    // File Upload
    fileUpload.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        if (!file.type.startsWith('image/')) {
            alert('Please upload an image file (png, jpeg, webp).');
            return;
        }

        const reader = new FileReader();
        reader.onload = (evt) => {
            const base64String = evt.target.result.split(',')[1];
            attachedFile = { mime_type: file.type, data: base64String };
            previewAudio.style.display = 'none';
            previewImage.style.display = 'block';
            previewImage.src = evt.target.result;
            previewContainer.style.display = 'block';
            sendBtn.removeAttribute('disabled');
        };
        reader.readAsDataURL(file);
    });

    // Voice Input via MediaRecorder
    let mediaRecorder = null;
    let audioChunks = [];
    
    micBtn.addEventListener('mousedown', startRecording);
    micBtn.addEventListener('touchstart', startRecording, {passive: true});
    
    window.addEventListener('mouseup', stopRecording);
    window.addEventListener('touchend', stopRecording);
    
    async function startRecording(e) {
        if (e.type === 'mousedown' && e.button !== 0) return; // Only left click
        if (mediaRecorder && mediaRecorder.state === 'recording') return;
        
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaRecorder = new MediaRecorder(stream);
            audioChunks = [];
            
            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) audioChunks.push(event.data);
            };
            
            mediaRecorder.onstop = () => {
                const audioBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType });
                const reader = new FileReader();
                reader.readAsDataURL(audioBlob);
                reader.onloadend = () => {
                    const base64String = reader.result.split(',')[1];
                    // Strip audio codec info from mime type string if present e.g. "audio/webm;codecs=opus"
                    const mime = audioBlob.type.split(';')[0];
                    attachedFile = { mime_type: mime, data: base64String };
                    
                    previewImage.style.display = 'none';
                    previewAudio.style.display = 'block';
                    previewAudio.src = URL.createObjectURL(audioBlob);
                    previewContainer.style.display = 'flex';
                    sendBtn.removeAttribute('disabled');
                };
                stream.getTracks().forEach(track => track.stop());
            };
            
            mediaRecorder.start();
            micBtn.classList.add('recording');
        } catch (err) {
            console.error('Microphone access denied:', err);
            alert('Microphone access denied. Please allow it to use Voice Input.');
        }
    }
    
    function stopRecording() {
        if (mediaRecorder && mediaRecorder.state === 'recording') {
            mediaRecorder.stop();
            micBtn.classList.remove('recording');
        }
    }

    removeImageBtn.addEventListener('click', clearAttachment);

    function clearAttachment() {
        attachedFile = null;
        fileUpload.value = '';
        previewContainer.style.display = 'none';
        previewImage.style.display = 'none';
        previewAudio.style.display = 'none';
        previewImage.src = '';
        previewAudio.src = '';
        checkSendBtnState();
    }

    function checkSendBtnState() {
        if ((messageInput.value.trim() || attachedFile) && !isGenerating) {
            sendBtn.removeAttribute('disabled');
        } else {
            sendBtn.setAttribute('disabled', 'true');
        }
    }

    // Markdown Configuration
    marked.setOptions({
        highlight: function(code, lang) {
            const language = hljs.getLanguage(lang) ? lang : 'plaintext';
            return hljs.highlight(code, { language }).value;
        },
        langPrefix: 'hljs language-',
        breaks: true
    });

    toggleSidebarBtn.addEventListener('click', () => {
        sidebar.classList.toggle('active');
    });

    messageInput.addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = (this.scrollHeight) + 'px';
        checkSendBtnState();
    });

    messageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    sendBtn.addEventListener('click', sendMessage);

    // Stop Stream Listener
    if (stopBtn) {
        stopBtn.addEventListener('click', () => {
            if (abortController) {
                abortController.abort();
                abortController = null;
            }
            if (window.speechSynthesis) window.speechSynthesis.cancel();
        });
    }

    // Scroll mechanics
    chatContainer.addEventListener('scroll', () => {
        const dist = chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight;
        if (dist > 200 && scrollBottomBtn) {
            scrollBottomBtn.style.display = 'flex';
        } else if (scrollBottomBtn) {
            scrollBottomBtn.style.display = 'none';
        }
    });

    if (scrollBottomBtn) {
        scrollBottomBtn.addEventListener('click', () => {
            chatContainer.scrollTo({ top: chatContainer.scrollHeight, behavior: 'smooth' });
        });
    }

    newChatBtn.addEventListener('click', () => {
        currentChatId = null;
        chatHistory = [];
        messagesContainer.innerHTML = '';
        welcomeScreen.style.display = 'flex';
        messageInput.value = '';
        messageInput.style.height = 'auto';
        clearAttachment();
        loadSidebarHistory();
        if (typeof randomizePrompts === 'function') randomizePrompts();
    });

    exportMdBtn.addEventListener('click', () => {
        if (!chatHistory || chatHistory.length === 0) {
            alert('No chat history to export.');
            return;
        }
        
        let mdContent = `# Chat Export\n_Generated by Botesh_\n\n---\n\n`;
        chatHistory.forEach(msg => {
            const roleName = msg.role === 'user' ? 'You' : 'Botesh';
            mdContent += `**${roleName}**:\n${msg.content}\n\n`;
        });
        
        const blob = new Blob([mdContent], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `botesh_export_${new Date().getTime()}.md`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });

    exportPdfBtn.addEventListener('click', () => {
        if (!messagesContainer.querySelector('.message')) {
            alert('No messages to export.');
            return;
        }
        
        const tempContainer = messagesContainer.cloneNode(true);
        tempContainer.style.padding = '20px';
        tempContainer.style.background = '#212121';
        tempContainer.style.color = '#ececec';
        
        // Hide UI elements not meant for PDF
        tempContainer.querySelectorAll('.copy-btn').forEach(btn => btn.style.display = 'none');
        
        var opt = {
          margin:       0.5,
          filename:     `botesh_export_${new Date().getTime()}.pdf`,
          image:        { type: 'jpeg', quality: 0.98 },
          html2canvas:  { scale: 2, useCORS: true, backgroundColor: '#212121' },
          jsPDF:        { unit: 'in', format: 'letter', orientation: 'portrait' }
        };
        
        const wrapper = document.createElement('div');
        wrapper.style.position = 'absolute';
        wrapper.style.left = '-9999px';
        wrapper.classList.add('main-content'); // Inherit styles
        wrapper.appendChild(tempContainer);
        document.body.appendChild(wrapper);
        
        exportPdfBtn.textContent = '⏳...';
        html2pdf().set(opt).from(tempContainer).save().then(() => {
            document.body.removeChild(wrapper);
            exportPdfBtn.textContent = '🖨️ PDF';
        });
    });

    const SUGGESTIONS = [
        "Write a zero-shot python script",
        "Explain quantum computing",
        "Give me ideas for a Sci-Fi story",
        "How do I center a div in CSS?",
        "Explain the theory of relativity simply",
        "Write a formal apology email to my boss",
        "What are the best practices for React?",
        "Create a workout plan for a beginner",
        "How do I make a chocolate cake?",
        "Explain black holes to a 5-year-old",
        "Write a funny poem about a cat",
        "What are the benefits of meditation?",
        "How do I invest in the stock market?",
        "Suggest a 3-day itinerary for Tokyo",
        "Help me debug a python script"
    ];

    const promptChips = document.querySelectorAll('.prompt-chip');
    
    function randomizePrompts() {
        const shuffled = [...SUGGESTIONS].sort(() => 0.5 - Math.random());
        promptChips.forEach((chip, index) => {
            if (shuffled[index]) {
                chip.textContent = shuffled[index];
            }
        });
    }

    randomizePrompts(); // Randomize on load

    promptChips.forEach(chip => {
        chip.addEventListener('click', () => {
            messageInput.value = chip.textContent;
            messageInput.style.height = 'auto';
            if (!isGenerating) {
                sendBtn.removeAttribute('disabled');
                sendMessage();
            }
        });
    });

    messagesContainer.addEventListener('click', (e) => {
        if (e.target.closest('.copy-btn')) {
            const btn = e.target.closest('.copy-btn');
            const content = btn.closest('.message-body').querySelector('.message-content').innerText;
            navigator.clipboard.writeText(content).then(() => {
                btn.innerHTML = '✅ Copied!';
                setTimeout(() => btn.innerHTML = '📋 Copy', 2000);
            });
        }
    });

    function createMessageElement(msgObj) {
        const div = document.createElement('div');
        div.className = `message ${msgObj.role}`;
        
        const avatar = msgObj.role === 'user' ? 'U' : '🤖';
        const copyBtn = msgObj.role === 'bot' ? `<button class="copy-btn">📋 Copy</button>` : '';
        const nameText = msgObj.role === 'bot' ? 'Botesh' : 'You';
        
        let fileHTML = '';
        if (msgObj.file) {
            if (msgObj.file.mime_type.startsWith('audio')) {
                fileHTML = `<audio controls src="data:${msgObj.file.mime_type};base64,${msgObj.file.data}" style="height: 36px; max-width: 250px; margin-bottom: 12px;"></audio>`;
            } else {
                fileHTML = `<img class="message-image" src="data:${msgObj.file.mime_type};base64,${msgObj.file.data}" alt="Uploaded Image">`;
            }
        }

        div.innerHTML = `
            <div class="message-inner">
                <div class="avatar ${msgObj.role}-avatar">${avatar}</div>
                <div class="message-body">
                    <div class="message-name">${nameText}</div>
                    ${fileHTML}
                    <div class="message-content markdown-body">
                        ${msgObj.content ? DOMPurify.sanitize(marked.parse(msgObj.content)) : ''}
                    </div>
                </div>
                ${copyBtn}
            </div>
        `;
        return div;
    }

    function addMessageToUI(msgObj) {
        const el = createMessageElement(msgObj);
        messagesContainer.appendChild(el);
        // Scroll the parent container
        chatContainer.scrollTo(0, chatContainer.scrollHeight);
    }

    // Database load logic
    async function loadSidebarHistory() {
        try {
            const res = await fetch('/api/chats');
            const chats = await res.json();
            historyList.innerHTML = '';
            chats.forEach(chat => {
                const div = document.createElement('div');
                div.className = `history-item ${chat.id === currentChatId ? 'active' : ''}`;
                const date = new Date(chat.updated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

                div.innerHTML = `
                    <div class="history-item-content">
                        <div class="history-item-title">${chat.title}</div>
                        <div class="history-date">${date}</div>
                    </div>
                    <button class="delete-chat-btn" title="Delete Chat" tabindex="-1">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"></path></svg>
                    </button>
                `;
                div.addEventListener('click', (e) => {
                    if (e.target.closest('.delete-chat-btn')) { deleteChat(chat.id, e); return; }
                    loadChatSession(chat.id);
                });
                historyList.appendChild(div);
            });
        } catch (e) {
            console.error("Failed to load history", e);
        }
    }

    async function deleteChat(chatId, event) {
        event.stopPropagation();
        if(!confirm("Are you sure you want to delete this chat forever?")) return;
        try {
            await fetch(`/api/chats/${chatId}`, { method: 'DELETE' });
            if (currentChatId === chatId) document.getElementById('new-chat-btn').click();
            else loadSidebarHistory();
        } catch (e) { console.error("Delete failed", e); }
    }

    async function loadChatSession(chatId) {
        if (isGenerating) return;
        try {
            const res = await fetch(`/api/chats/${chatId}`);
            if (!res.ok) throw new Error("Failed to load");
            const data = await res.json();
            
            currentChatId = data.id;
            chatHistory = data.history;
            welcomeScreen.style.display = 'none';
            messagesContainer.innerHTML = '';
            
            chatHistory.forEach(msg => {
                const uiMsg = { ...msg, role: msg.role === 'user' ? 'user' : 'bot' };
                addMessageToUI(uiMsg);
            });
            loadSidebarHistory();
            
            if(window.innerWidth <= 768) sidebar.classList.remove('active');
        } catch (e) { console.error(e); }
    }

    async function sendMessage() {
        if (isGenerating) return;
        
        const text = messageInput.value.trim();
        if (!text && !attachedFile) return;

        if (text === '/clear') {
            document.getElementById('new-chat-btn').click();
            return;
        }

        const apiKey = apiKeyInput.value.trim();
        if (!apiKey) {
            alert("Please enter your Gemini API Key in the sidebar.");
            return;
        }

        const currentAttachment = attachedFile;
        const userMsgObj = { role: 'user', content: text };
        if (currentAttachment) userMsgObj.file = currentAttachment;

        addMessageToUI(userMsgObj);
        const historySnapshot = [...chatHistory]; 
        
        messageInput.value = '';
        messageInput.style.height = 'auto';
        clearAttachment();
        welcomeScreen.style.display = 'none';
        
        if (window.speechSynthesis) window.speechSynthesis.cancel();

        // Swap Buttons & start generating
        isGenerating = true;
        sendBtn.style.display = 'none';
        if (stopBtn) stopBtn.style.display = 'flex';
        abortController = new AbortController();

        const botMsgObj = { role: 'bot', content: '' };
        const messageElement = createMessageElement(botMsgObj);
        
        const contentElement = messageElement.querySelector('.message-content');
        contentElement.innerHTML = `
            <div class="typing-indicator" id="typing-indicator">
                <div class="dot"></div>
                <div class="dot"></div>
                <div class="dot"></div>
            </div>
        `;
        messagesContainer.appendChild(messageElement);
        chatContainer.scrollTo({ top: chatContainer.scrollHeight, behavior: 'smooth' });

        try {
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: abortController.signal,
                body: JSON.stringify({
                    api_key: apiKey,
                    message: text,
                    file: currentAttachment,
                    history: historySnapshot,
                    system_prompt: systemPromptInput.value,
                    model: modelSelect.value,
                    temperature: temperatureSlider.value,
                    use_web_search: webSearchCheckbox.checked,
                    auto_tune: autoTuneCheckbox ? autoTuneCheckbox.checked : false,
                    chat_id: currentChatId
                })
            });

            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'Server error');
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let fullResponse = '';
            let buffer = '';
            let ttsBuffer = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                
                buffer += decoder.decode(value, { stream: true });
                
                let boundary = buffer.indexOf('\n\n');
                while (boundary !== -1) {
                    const block = buffer.slice(0, boundary).trim();
                    buffer = buffer.slice(boundary + 2);
                    
                    if (block.startsWith('data: ')) {
                        let data;
                        try {
                            data = JSON.parse(block.substring(6));
                        } catch (e) {
                            console.error("Parse error on block:", block, e);
                            continue;
                        }
                        
                        if (data.error) {
                            throw new Error(data.error); // Break out to the main catch block
                        }
                        
                        if (data.chat_id) {
                            currentChatId = data.chat_id;
                            loadSidebarHistory(); 
                            continue;
                        }
                        
                        if (data.update_settings) {
                            if (data.model) {
                                modelSelect.value = data.model;
                            }
                            if (data.temperature !== undefined) {
                                temperatureSlider.value = data.temperature;
                                tempValDisplay.textContent = Math.round(data.temperature * 10) / 10;
                            }
                            if (data.use_web_search !== undefined) {
                                webSearchCheckbox.checked = data.use_web_search;
                            }
                            saveSettings();
                            continue;
                        }
                        
                        if (data.done) continue;
                        
                        if (data.text !== undefined) {
                            const indicator = contentElement.querySelector('#typing-indicator');
                            if (indicator) indicator.remove();
                            
                            fullResponse += data.text;
                            contentElement.innerHTML = DOMPurify.sanitize(marked.parse(fullResponse));
                            
                            // Handle incremental TTS
                            if (ttsToggle && ttsToggle.checked) {
                                ttsBuffer += data.text;
                                // Test if ttsBuffer contains a split punctuation (. ? ! \n)
                                const match = ttsBuffer.match(/([.?!]|\n)+/);
                                if (match) {
                                    const splitIndex = match.index + match[0].length;
                                    const sentence = ttsBuffer.substring(0, splitIndex).replace(/⚙️|\*|✅|_|#/g, '').trim();
                                    ttsBuffer = ttsBuffer.substring(splitIndex);
                                    if (sentence.length > 2) {
                                        const utterance = new SpeechSynthesisUtterance(sentence);
                                        window.speechSynthesis.speak(utterance);
                                    }
                                }
                            }
                            
                            // Force auto-scroll to the bottom as new text arrives on the correct scrollable parent element
                            chatContainer.scrollTo(0, chatContainer.scrollHeight);
                        }
                    }
                    boundary = buffer.indexOf('\n\n');
                }
            }

            // Valid finish
            if (ttsToggle && ttsToggle.checked && ttsBuffer.trim().length > 0) {
                const sentence = ttsBuffer.replace(/⚙️|\*|✅|_|#/g, '').trim();
                if (sentence.length > 0) {
                    const utterance = new SpeechSynthesisUtterance(sentence);
                    window.speechSynthesis.speak(utterance);
                }
            }

            const histUserMsg = { role: 'user', content: text };
            if (currentAttachment) histUserMsg.file = currentAttachment;
            chatHistory.push(histUserMsg);
            chatHistory.push({ role: 'model', content: fullResponse });

        } catch (error) {
            if (error.name === 'AbortError') {
                contentElement.innerHTML += `<p style="margin-top: 10px; color: #888; font-style: italic;">[Stopped by user]</p>`;
            } else {
                contentElement.innerHTML = `
                    <div style="color: #ff5555; margin-bottom: 10px; font-weight: bold;">⚠️ Error: ${error.message}</div>
                    <button class="retry-btn" style="padding: 6px 12px; background: transparent; border: 1px solid #ff5555; color: #ff5555; border-radius: 6px; cursor: pointer; display: flex; align-items: center; gap: 5px;">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 4v6h6M23 20v-6h-6M20.49 9A9 9 0 005.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 013.51 15"></path></svg>
                        Retry
                    </button>
                `;
                
                const retryBtn = contentElement.querySelector('.retry-btn');
                retryBtn.addEventListener('click', () => {
                    // Restore the state for a retry operation
                    messageInput.value = text;
                    attachedFile = currentAttachment;
                    
                    // Remove both the failed Bot message window and the User message right above it
                    const botMsgNode = contentElement.closest('.message');
                    const userMsgNode = botMsgNode.previousElementSibling;
                    
                    botMsgNode.remove();
                    if (userMsgNode && userMsgNode.classList.contains('user')) {
                        userMsgNode.remove();
                    }
                    
                    // Execute the send logic again automatically
                    sendMessage();
                });
            }
        } finally {
            isGenerating = false;
            abortController = null;
            if (stopBtn) stopBtn.style.display = 'none';
            sendBtn.style.display = 'flex';
            checkSendBtnState();
        }
    }

    loadSidebarHistory();
});

document.addEventListener('DOMContentLoaded', () => {
    const rhythmContainer = document.getElementById('rhythm-container');
    const lyricInput = document.getElementById('lyric-input');
    const recognizedTextDiv = document.getElementById('recognizedText');
    const rhymesDiv = document.getElementById('rhymes');
    const startStopBtn = document.getElementById('startStopBtn');
    const statusMessageDiv = document.getElementById('status-message');
    const speechLanguageSelect = document.getElementById('speech-language');
    const fetchRhymesBtn = document.getElementById('fetch-rhymes-btn');
    const clearBtn = document.getElementById('clear-btn');

    const CONFIG = {
        initialBeats: 4,
        subdivisionsPerBeat: 4,
        rhymePageSize: 12
    };

    const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;

    let beats = [];
    let listening = false;
    let recognition = null;
    let stopRequested = false;
    let rhymeResults = [];
    let rhymePage = 0;
    let currentRhymeWord = '';

    function createBeat() {
        return {
            subdivisions: Array.from(
                { length: CONFIG.subdivisionsPerBeat },
                () => ({ active: true, lyric: '' })
            )
        };
    }

    function initializeBeats(numBeats = CONFIG.initialBeats) {
        beats = Array.from({ length: numBeats }, createBeat);
    }

    function addMoreBeats(numBeats = 1) {
        for (let i = 0; i < numBeats; i += 1) {
            beats.push(createBeat());
        }
    }

    function setStatus(message, type = 'info') {
        statusMessageDiv.textContent = message;
        statusMessageDiv.className = `panel status ${type}`;
    }

    function clearStatus() {
        statusMessageDiv.textContent = '';
        statusMessageDiv.className = 'panel';
    }

    function normalizeWord(word) {
        return (word || '')
            .toLowerCase()
            .replace(/[^\p{L}\p{N}'-]+/gu, '')
            .trim();
    }

    function getLastWord(text) {
        const words = (text || '').trim().split(/\s+/).filter(Boolean);
        if (words.length === 0) {
            return '';
        }
        return normalizeWord(words[words.length - 1]);
    }

    function toggleSubdivisionActive(beatIndex, subdivisionIndex) {
        const subdivision = beats[beatIndex].subdivisions[subdivisionIndex];
        subdivision.active = !subdivision.active;
        syncLyricsToBeats();
        renderRhythmGrid();
    }

    function renderRhythmGrid() {
        rhythmContainer.innerHTML = '';

        beats.forEach((beat, beatIndex) => {
            const beatElement = document.createElement('div');
            beatElement.className = 'beat';

            beat.subdivisions.forEach((subdivision, subdivisionIndex) => {
                const subdivisionElement = document.createElement('div');
                subdivisionElement.className = `subdivision ${subdivision.active ? 'active' : ''}`;
                subdivisionElement.textContent = subdivision.lyric;
                subdivisionElement.setAttribute('role', 'button');
                subdivisionElement.setAttribute('tabindex', '0');
                subdivisionElement.setAttribute('aria-pressed', String(subdivision.active));

                subdivisionElement.addEventListener('click', () => {
                    toggleSubdivisionActive(beatIndex, subdivisionIndex);
                });

                subdivisionElement.addEventListener('keydown', (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        toggleSubdivisionActive(beatIndex, subdivisionIndex);
                    }
                });

                beatElement.appendChild(subdivisionElement);
            });

            rhythmContainer.appendChild(beatElement);
        });
    }

    function syncLyricsToBeats() {
        const lyrics = lyricInput.value.trim().split(/\s+/).filter(Boolean);
        const requiredBeats = Math.max(
            CONFIG.initialBeats,
            Math.ceil(lyrics.length / CONFIG.subdivisionsPerBeat)
        );

        if (requiredBeats > beats.length) {
            addMoreBeats(requiredBeats - beats.length);
        }

        let lyricIndex = 0;
        beats.forEach((beat) => {
            beat.subdivisions.forEach((subdivision) => {
                if (!subdivision.active) {
                    subdivision.lyric = '';
                    return;
                }

                if (lyricIndex < lyrics.length) {
                    subdivision.lyric = lyrics[lyricIndex];
                    lyricIndex += 1;
                } else {
                    subdivision.lyric = '';
                }
            });
        });
    }

    function renderRecognizedText(transcript) {
        recognizedTextDiv.innerHTML = '';
        if (!transcript) {
            return;
        }

        const paragraph = document.createElement('p');
        const prefix = document.createTextNode('You said: ');
        const strong = document.createElement('strong');
        strong.textContent = transcript;
        paragraph.appendChild(prefix);
        paragraph.appendChild(strong);
        recognizedTextDiv.appendChild(paragraph);
    }

    function updateListeningButton() {
        startStopBtn.textContent = listening ? 'Stop Listening' : 'Start Listening';
    }

    function speechErrorMessage(errorCode) {
        switch (errorCode) {
            case 'not-allowed':
            case 'service-not-allowed':
                return 'Microphone access denied. Allow microphone permission and try again.';
            case 'audio-capture':
                return 'No microphone detected. Check your audio input device.';
            case 'network':
                return 'Network issue during speech recognition. Try again.';
            case 'no-speech':
                return 'No speech detected. Try speaking closer to the microphone.';
            default:
                return 'Speech recognition failed. Please try again.';
        }
    }

    function renderRhymes() {
        rhymesDiv.innerHTML = '';

        if (!currentRhymeWord) {
            return;
        }

        const title = document.createElement('h3');
        title.textContent = `Rhymes for "${currentRhymeWord}"`;
        rhymesDiv.appendChild(title);

        if (rhymeResults.length === 0) {
            const empty = document.createElement('p');
            empty.textContent = 'No rhymes found.';
            rhymesDiv.appendChild(empty);
            return;
        }

        const totalPages = Math.ceil(rhymeResults.length / CONFIG.rhymePageSize);
        rhymePage = Math.max(0, Math.min(rhymePage, totalPages - 1));

        const start = rhymePage * CONFIG.rhymePageSize;
        const end = start + CONFIG.rhymePageSize;
        const pageItems = rhymeResults.slice(start, end);

        const list = document.createElement('ul');
        pageItems.forEach((word) => {
            const item = document.createElement('li');
            item.textContent = word;
            list.appendChild(item);
        });
        rhymesDiv.appendChild(list);

        if (totalPages > 1) {
            const controls = document.createElement('div');
            controls.className = 'rhyme-pagination';
            controls.innerHTML = `
                <button type="button" data-page-action="prev" ${rhymePage === 0 ? 'disabled' : ''}>Prev</button>
                <span>Page ${rhymePage + 1} of ${totalPages}</span>
                <button type="button" data-page-action="next" ${rhymePage >= totalPages - 1 ? 'disabled' : ''}>Next</button>
            `;
            rhymesDiv.appendChild(controls);
        }
    }

    async function fetchRhymes(word) {
        const normalizedWord = normalizeWord(word);
        if (!normalizedWord) {
            setStatus('Type text first to fetch rhymes for the last word.', 'warning');
            return;
        }

        currentRhymeWord = normalizedWord;
        rhymeResults = [];
        rhymePage = 0;
        setStatus(`Loading rhymes for "${normalizedWord}"...`, 'info');

        try {
            const params = new URLSearchParams({
                rel_rhy: normalizedWord
            });
            if (speechLanguageSelect.value.startsWith('ru')) {
                params.set('v', 'ru');
            }

            const response = await fetch(`https://api.datamuse.com/words?${params.toString()}`);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const words = await response.json();
            rhymeResults = words.map((entry) => entry.word).filter(Boolean);
            renderRhymes();

            if (rhymeResults.length === 0) {
                setStatus(`No rhymes found for "${normalizedWord}".`, 'warning');
            } else {
                clearStatus();
            }
        } catch (error) {
            console.error('Error fetching rhymes:', error);
            rhymeResults = [];
            renderRhymes();
            setStatus('Could not fetch rhymes. Please try again later.', 'error');
        }
    }

    function initializeRecognition() {
        if (!SpeechRecognitionCtor) {
            return null;
        }

        const instance = new SpeechRecognitionCtor();
        instance.continuous = true;
        instance.interimResults = false;
        instance.lang = speechLanguageSelect.value;

        instance.onresult = (event) => {
            const transcript = event.results[event.results.length - 1][0].transcript.trim();
            if (!transcript) {
                return;
            }

            renderRecognizedText(transcript);
            lyricInput.value = `${lyricInput.value.trim()} ${transcript}`.trim();
            lyricInput.value += ' ';
            syncLyricsToBeats();
            renderRhythmGrid();
            fetchRhymes(getLastWord(transcript));
        };

        instance.onerror = (event) => {
            console.error('Speech recognition error:', event.error);
            listening = false;
            updateListeningButton();
            setStatus(speechErrorMessage(event.error), 'error');
        };

        instance.onend = () => {
            if (stopRequested) {
                stopRequested = false;
                return;
            }
            if (listening) {
                listening = false;
                updateListeningButton();
                setStatus('Speech recognition stopped.', 'warning');
            }
        };

        return instance;
    }

    function configureSpeechSupport() {
        if (!SpeechRecognitionCtor) {
            startStopBtn.disabled = true;
            setStatus(
                'Speech recognition is not supported in this browser. Use Chrome/Edge with microphone access.',
                'warning'
            );
            return;
        }
        clearStatus();
    }

    function toggleListening() {
        if (!SpeechRecognitionCtor) {
            return;
        }

        if (listening) {
            listening = false;
            stopRequested = true;
            updateListeningButton();
            if (recognition) {
                recognition.stop();
            }
            setStatus('Listening stopped.', 'info');
            return;
        }

        if (!recognition || recognition.lang !== speechLanguageSelect.value) {
            recognition = initializeRecognition();
        }

        if (!recognition) {
            setStatus('Failed to initialize speech recognition.', 'error');
            return;
        }

        try {
            recognition.start();
            listening = true;
            updateListeningButton();
            renderRecognizedText('');
            setStatus('Listening... speak now.', 'success');
        } catch (error) {
            console.error('Failed to start speech recognition:', error);
            listening = false;
            updateListeningButton();
            setStatus('Could not start listening. Check microphone permissions.', 'error');
        }
    }

    function clearAll() {
        if (listening && recognition) {
            listening = false;
            stopRequested = true;
            recognition.stop();
            updateListeningButton();
        }

        lyricInput.value = '';
        renderRecognizedText('');
        currentRhymeWord = '';
        rhymeResults = [];
        rhymePage = 0;
        rhymesDiv.innerHTML = '';
        initializeBeats();
        syncLyricsToBeats();
        renderRhythmGrid();
        clearStatus();
    }

    lyricInput.addEventListener('input', () => {
        syncLyricsToBeats();
        renderRhythmGrid();
    });

    fetchRhymesBtn.addEventListener('click', () => {
        fetchRhymes(getLastWord(lyricInput.value));
    });

    clearBtn.addEventListener('click', clearAll);

    rhymesDiv.addEventListener('click', (event) => {
        const target = event.target;
        if (!(target instanceof HTMLButtonElement)) {
            return;
        }

        const action = target.dataset.pageAction;
        if (action === 'prev' && rhymePage > 0) {
            rhymePage -= 1;
            renderRhymes();
        } else if (action === 'next') {
            const maxPage = Math.ceil(rhymeResults.length / CONFIG.rhymePageSize) - 1;
            if (rhymePage < maxPage) {
                rhymePage += 1;
                renderRhymes();
            }
        }
    });

    speechLanguageSelect.addEventListener('change', () => {
        const previousRecognition = recognition;
        recognition = null;
        if (listening) {
            listening = false;
            stopRequested = true;
            updateListeningButton();
            if (previousRecognition) {
                previousRecognition.stop();
            }
            setStatus('Language changed. Press Start Listening to continue.', 'info');
        }
    });

    initializeBeats();
    syncLyricsToBeats();
    renderRhythmGrid();
    configureSpeechSupport();
    updateListeningButton();
    startStopBtn.addEventListener('click', toggleListening);
});

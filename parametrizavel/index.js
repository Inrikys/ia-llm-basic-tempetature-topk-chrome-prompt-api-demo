const SESSION_OPTIONS = {
    expectedInputs: [{ type: 'text', languages: ['en'] }],
    expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

// Valores válidos de samplingMode na Web (substituem temperature e topK fora de extensões)
const SAMPLING_MODES = [
    'most-predictable',
    'predictable',
    'slightly-predictable',
    'balanced',
    'slightly-creative',
    'creative',
    'most-creative',
];

const aiContext = {
    session: null,
    abortController: null,
    isGenerating: false,
};

const elements = {
    samplingMode: document.getElementById('sampling-mode'), // <select> ou <input type="range" min="0" max="6">
    samplingModeValue: document.getElementById('sampling-mode-value'),
    form: document.getElementById('question-form'),
    questionInput: document.getElementById('question'),
    output: document.getElementById('output'),
    button: document.getElementById('ask-button'),
    year: document.getElementById('year'),
};

function getSelectedSamplingMode() {
    if (!elements.samplingMode) return 'balanced';
    const rawValue = elements.samplingMode.value;
    // Suporta tanto um <select> com o nome do modo quanto um <input type="range"> de 0 a 6
    return SAMPLING_MODES.includes(rawValue)
        ? rawValue
        : (SAMPLING_MODES[Number(rawValue)] ?? 'balanced');
}

function setupEventListeners() {
    elements.samplingMode?.addEventListener('input', () => {
        if (elements.samplingModeValue) {
            elements.samplingModeValue.textContent = getSelectedSamplingMode();
        }
    });

    elements.form.addEventListener('submit', async (event) => {
        event.preventDefault();

        if (aiContext.isGenerating) {
            toggleSendOrStopButton(false);
            return;
        }

        await onSubmitQuestion();
    });
}

async function onSubmitQuestion() {
    const question = elements.questionInput.value;
    if (!question.trim()) return;

    const samplingMode = getSelectedSamplingMode();
    console.log('Using samplingMode:', samplingMode);

    toggleSendOrStopButton(true);
    elements.output.textContent = 'Processing your question...';

    try {
        const aiResponseChunks = askAI(question, samplingMode);
        elements.output.textContent = '';

        for await (const chunk of aiResponseChunks) {
            if (aiContext.abortController?.signal.aborted) {
                break;
            }
            elements.output.textContent += chunk;
        }
    } catch (error) {
        if (error.name !== 'AbortError') {
            console.error('Erro ao gerar resposta:', error);
            elements.output.textContent = `⚠️ Erro: ${error.message}`;
        }
    } finally {
        toggleSendOrStopButton(false);
    }
}

function toggleSendOrStopButton(isGenerating) {
    if (isGenerating) {
        aiContext.isGenerating = true;
        elements.button.textContent = 'Parar';
        elements.button.classList.add('stop-button');
    } else {
        aiContext.abortController?.abort();
        aiContext.isGenerating = false;
        elements.button.textContent = 'Enviar';
        elements.button.classList.remove('stop-button');
    }
}

async function* askAI(question, samplingMode) {
    aiContext.abortController?.abort();
    aiContext.abortController = new AbortController();

    // Encerra a sessão anterior antes de criar uma nova com o modo de amostragem atualizado
    if (aiContext.session) {
        aiContext.session.destroy();
        aiContext.session = null;
    }

    const session = await LanguageModel.create({
        ...SESSION_OPTIONS,
        samplingMode,
        signal: aiContext.abortController.signal,
        initialPrompts: [
            {
                role: 'system',
                content: `Você é um assistente de IA que responde de forma clara e objetiva.
Responda sempre em formato de texto ao invés de markdown.`,
            },
        ],
    });

    // Salva a sessão ativa no contexto para poder destruí-la na próxima submissão
    aiContext.session = session;

    const responseStream = session.promptStreaming(
        [
            {
                role: 'user',
                content: question,
            },
        ],
        {
            signal: aiContext.abortController.signal,
        }
    );

    for await (const chunk of responseStream) {
        if (aiContext.abortController.signal.aborted) {
            break;
        }
        yield chunk;
    }
}

async function checkRequirements() {
    const errors = [];

    if (!('LanguageModel' in self)) {
        errors.push('⚠️ As APIs nativas de IA não estão ativas neste navegador.');
        errors.push('Ative a seguinte flag em chrome://flags/:');
        errors.push('- Prompt API for Gemini Nano (chrome://flags/#prompt-api-for-gemini-nano)');
        errors.push('Depois reinicie o Chrome e tente novamente.');
        return errors;
    }

    // Passa exatamente as mesmas expectedInputs e expectedOutputs usadas em create()
    const availability = await LanguageModel.availability(SESSION_OPTIONS);
    console.log('Language Model Availability:', availability);

    if (availability === 'available') {
        return null;
    }

    if (availability === 'unavailable') {
        errors.push('⚠️ O seu dispositivo ou idioma configurado não é compatível com o modelo nativo.');
        return errors;
    }

    if (availability === 'downloading') {
        errors.push('⚠️ O modelo de linguagem de IA está sendo baixado. Aguarde a conclusão e recarregue a página.');
        return errors;
    }

    if (availability === 'downloadable') {
        // Exige interação do usuário (UserActivation) antes de chamar create() para download
        if (!navigator.userActivation.isActive) {
            elements.output.innerHTML = '⚠️ O modelo precisa ser baixado. <strong>Clique em qualquer lugar da página</strong> para iniciar o download.';
            await new Promise((resolve) => {
                window.addEventListener('pointerdown', resolve, { once: true });
                window.addEventListener('keydown', resolve, { once: true });
            });
        }

        elements.output.textContent = 'Baixando modelo de IA: 0%...';

        try {
            const session = await LanguageModel.create({
                ...SESSION_OPTIONS,
                monitor(m) {
                    m.addEventListener('downloadprogress', (e) => {
                        // e.loaded já é normalizado entre 0 e 1 na especificação atual
                        const percent = Math.round(e.loaded * 100);
                        elements.output.textContent = `Baixando modelo de IA: ${percent}%...`;
                    });
                },
            });
            session.destroy();

            const newAvailability = await LanguageModel.availability(SESSION_OPTIONS);
            if (newAvailability === 'available') {
                elements.output.textContent = '';
                return null;
            }
        } catch (error) {
            console.error('Error downloading model:', error);
            errors.push(`⚠️ Erro ao baixar o modelo: ${error.message}`);
        }
    }

    return errors.length ? errors : null;
}

(async function main() {
    elements.year.textContent = new Date().getFullYear();

    const reqErrors = await checkRequirements();
    if (reqErrors) {
        elements.output.innerHTML = reqErrors.join('<br/>');
        elements.button.disabled = true;
        return;
    }

    if (elements.samplingModeValue) {
        elements.samplingModeValue.textContent = getSelectedSamplingMode();
    }

    setupEventListeners();
})();
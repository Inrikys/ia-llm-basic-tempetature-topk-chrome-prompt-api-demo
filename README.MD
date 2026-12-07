🤖 Chrome Built-in AI — Prompt API (LanguageModel)

Exemplos práticos utilizando a Prompt API nativa do Google Chrome (executando o modelo Gemini Nano localmente no navegador, sem necessidade de servidor ou chaves de API externas).

🛠️ Como habilitar a Prompt API no Google Chrome

Para executar os exemplos localmente, você precisa de um ambiente compatível e ativar as flags experimentais do navegador.

1. Pré-requisitos de Hardware e Sistema

Navegador: Google Chrome ou Chrome Canary atualizado (Desktop). Não funciona em dispositivos móveis.

Sistema Operacional: Windows 10/11, macOS 13+ (Ventura ou superior), Linux ou ChromeOS (Chromebook Plus).

Armazenamento: Pelo menos 22 GB de espaço livre no disco onde está o perfil do Chrome.

Hardware: GPU com mais de 4 GB de VRAM ou CPU com 16 GB+ de RAM e 4+ núcleos.

2. Ativando as Flags (chrome://flags)

Abra uma nova aba no Chrome e acesse:

chrome://flags/#optimization-guide-on-device-model


Altere a opção para Enabled BypassPerfRequirement (isso evita bloqueios caso o navegador não reconheça automaticamente o hardware).

Em seguida, acesse a flag da Prompt API:

chrome://flags/#prompt-api-for-gemini-nano


Altere a opção para Enabled (ou Enabled Multilingual caso queira testar suporte expandido a idiomas).

Clique no botão Relaunch no canto inferior direito para reiniciar o navegador.

3. Verificando o Download do Modelo

Após reiniciar o Chrome, acesse:

chrome://on-device-internals


Vá até a aba Model Status (ou Estado do agente) para acompanhar o download e verificar se o Gemini Nano está pronto.

Você também pode abrir o DevTools (F12) na aba Console e executar:

await LanguageModel.availability();
// Retornos possíveis: "available", "downloadable", "downloading" ou "unavailable"


Nota sobre idiomas: Os modelos integrados do Chrome suportam oficialmente en, es, ja, de e fr na declaração de expectedInputs/expectedOutputs. Caso "pt" retorne "unavailable" na sua versão do Chrome, altere o código de idioma das opções para "en" e mantenha o system prompt em português — o modelo responderá em português normalmente.

🧠 Como os códigos foram pensados

Os dois exemplos foram atualizados para seguir a especificação oficial vigente da Prompt API para a Web, corrigindo métodos legados e respeitando o ciclo de vida e as regras de segurança do navegador.

1. Exemplo Minimalista (Execução Direta + Renderização Markdown)

Este código foi projetado para ser uma prova de conceito rápida e autocontida, executada imediatamente via IIFE (async () => { ... }).

Paridade de Configuração (sessionOptions): A documentação exige que as mesmas modalidades e idiomas (expectedInputs e expectedOutputs) sejam passados tanto para LanguageModel.availability() quanto para LanguageModel.create(). Centralizar isso em um único objeto evita falhas silenciosas de compatibilidade.

Respeito à Ativação do Usuário (UserActivation): Caso o modelo ainda não esteja baixado no dispositivo ("downloadable" ou "downloading"), o Chrome bloqueia o início do download sem uma interação prévia do usuário. O código verifica navigator.userActivation.isActive e, se necessário, aguarda um clique (pointerdown) ou tecla (keydown) antes de chamar create().

Feedback de Download e Streaming: Utiliza o callback monitor com o evento downloadprogress (e.loaded * 100) para exibir o percentual de download na tela e, em seguida, consome session.promptStreaming() com for await...of para converter cada fragmento (chunk) em HTML via markdown.js em tempo real.

Liberação de Memória: Chama session.destroy() ao final do fluxo para liberar a RAM/VRAM alocada pelo modelo.

2. Exemplo Interativo (Interface Completa com Controle de Fluxo)

Este código estrutura uma aplicação completa com formulário, controle de criatividade, cancelamento de resposta e diagnóstico de ambiente.

Validação Preventiva (checkRequirements): Antes de liberar o botão de envio, a função valida se LanguageModel existe no escopo global ('LanguageModel' in self), diagnostica os quatro estados possíveis de availability() e gerencia o download inicial sob demanda com barra de progresso textual.

Migração para samplingMode: Na especificação atual para páginas Web, os parâmetros numéricos temperature, topK e LanguageModel.params() ficaram restritos a Extensões do Chrome. Para a Web, o código foi adaptado para usar samplingMode com valores semânticos (como 'balanced', 'predictable' e 'creative').

Gerenciamento de Sessão e Ciclo de Vida (aiContext): Armazena a referência da sessão ativa (aiContext.session). Sempre que o usuário altera o samplingMode e faz uma nova pergunta, a sessão anterior é destruída (session.destroy()) antes de instanciar a nova, evitando vazamento de memória (memory leaks).

Cancelamento Instantâneo com AbortController: O botão alterna dinamicamente entre Enviar e Parar. Ao clicar em Parar (ou disparar uma nova pergunta antes da anterior terminar), abortController.abort() interrompe tanto o LanguageModel.create() quanto o loop de leitura do promptStreaming(), garantindo uma interface responsiva sem respostas sobrepostas.

Consumo Assíncrono com async function*: A função geradora askAI isola toda a comunicação com o modelo e entrega os chunks sob demanda para a camada de UI (onSubmitQuestion), separando a lógica de IA da manipulação do DOM.
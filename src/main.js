import './style.css'

const FORM_ACTION =
  'https://docs.google.com/forms/d/e/1FAIpQLSfkmd1GBFU8Bq7NgbvCQO4_T9e_CPIzwfEP1O7AAoXl13Ey4Q/formResponse'

const GPT_API_ENDPOINT = 'https://api.openai.com/v1/chat/completions'
const GPT_API_KEY = import.meta.env.VITE_OPENAI_API_KEY
const GPT_MODEL = import.meta.env.VITE_OPENAI_MODEL || 'gpt-4o-mini'

const app = document.querySelector('#app')

app.innerHTML = `
  <section class="content-grid">
    <div class="form-section">
      <header>
        <p class="eyebrow">Yonsei Web-App Lab</p>
        <h1>Web App+Google Forms</h1>
        <p class="subtitle">
          아래 입력폼을 작성하면 Google Form으로 바로 전달됩니다.
        </p>
      </header>

      <form id="feedback-form" class="feedback-form">
        <label class="field-group">
          <span>이름</span>
          <input
            type="text"
            name="entry.1995701675"
            placeholder="정재희"
            required
          />
        </label>

        <label class="field-group">
          <span>학번</span>
          <input
            type="text"
            name="entry.537922374"
            placeholder="2025XXXX"
            required
          />
        </label>

        <label class="field-group">
          <span>하고 싶은 말</span>
          <textarea
            name="entry.73182059"
            rows="4"
            placeholder="하고 싶은 말을 자유롭게 적어주세요."
          ></textarea>
        </label>

        <input type="hidden" id="conversation-entry" name="entry.1275205261" />
        <input type="hidden" id="reflection-entry" name="entry.119219932" />

        <button type="submit">Google Form으로 전송</button>
        <p class="status-text" id="status-text" aria-live="polite"></p>
      </form>
    </div>

    <aside class="side-panel">
      <article class="panel-card">
        <header>
          <p class="eyebrow">예시 1</p>
          <h2>GPT와 오늘 목표 시간 설정</h2>
          <p class="subtitle">
            GPT API Key는 <code>.env</code>에 <code>VITE_OPENAI_API_KEY</code>로 저장한다고
            가정했습니다.
          </p>
        </header>
        <div class="chat-box">
          <div class="chat-log" id="chat-log" aria-live="polite"></div>
          <form id="chat-form" class="chat-input-row">
            <input
              type="text"
              id="chat-input"
              placeholder="오늘 공부 목표를 물어보세요."
              autocomplete="off"
            />
            <button type="submit" class="ghost-button">대화</button>
          </form>
        </div>
        <p class="helper-text">
          마지막에 제출 버튼을 누르면 나눈 대화 전체가 Google Form으로 전달됩니다.
        </p>
      </article>

      <article class="panel-card">
        <header>
          <p class="eyebrow">예시 2</p>
          <h2>어제 공부 자기 성찰 + GPT 피드백</h2>
        </header>
        <label class="field-group">
          <span>어제 공부 내용/시간을 적어주세요</span>
          <textarea
            id="reflection-input"
            rows="4"
            placeholder="어제는 3시간 동안 회귀 모델을 복습했어요..."
          ></textarea>
        </label>
        <button id="generate-feedback" class="ghost-button">
          GPT 피드백 생성
        </button>
        <div class="feedback-area" id="feedback-area">
          <p class="feedback-label">GPT 피드백</p>
          <p id="feedback-text">아직 생성된 피드백이 없습니다.</p>
        </div>
        <p class="helper-text">
          자기 성찰과 생성된 피드백이 함께 Google Form으로 전송됩니다.
        </p>
      </article>
    </aside>
  </section>
`

const form = document.querySelector('#feedback-form')
const statusText = document.querySelector('#status-text')
const conversationEntry = document.querySelector('#conversation-entry')
const reflectionEntry = document.querySelector('#reflection-entry')
const chatForm = document.querySelector('#chat-form')
const chatInput = document.querySelector('#chat-input')
const chatLog = document.querySelector('#chat-log')
const reflectionInput = document.querySelector('#reflection-input')
const feedbackButton = document.querySelector('#generate-feedback')
const feedbackText = document.querySelector('#feedback-text')

const conversationMessages = []
let reflectionFeedback = ''

const appendChatMessage = (role, content) => {
  conversationMessages.push({ role, content })
  const bubble = document.createElement('div')
  bubble.className = `chat-bubble ${role}`
  bubble.textContent = content
  chatLog.appendChild(bubble)
  chatLog.scrollTop = chatLog.scrollHeight
}

const buildConversationPayload = () =>
  conversationMessages
    .map((message, index) => `${index + 1}. [${message.role}] ${message.content}`)
    .join('\n')

const buildReflectionPayload = () => {
  const reflection = reflectionInput.value.trim()
  if (!reflection && !reflectionFeedback) return ''
  return `Self-Reflection:\n${reflection || '(empty)'}\n\nGPT Feedback:\n${
    reflectionFeedback || '(empty)'
  }`
}

const requestGptCompletion = async (messages, fallback) => {
  if (!GPT_API_KEY) {
    return fallback
  }

  try {
    const response = await fetch(GPT_API_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${GPT_API_KEY}`,
      },
      body: JSON.stringify({
        model: GPT_MODEL,
        messages,
        temperature: 0.6,
      }),
    })

    if (!response.ok) {
      throw new Error('GPT 요청 실패')
    }

    const data = await response.json()
    return data.choices?.[0]?.message?.content?.trim() || fallback
  } catch (error) {
    console.error(error)
    return fallback
  }
}

chatForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  const userMessage = chatInput.value.trim()
  if (!userMessage) return

  appendChatMessage('user', userMessage)
  chatInput.value = ''

  const assistantResponse = await requestGptCompletion(
    [
      {
        role: 'system',
        content:
          '너는 학습 코치를 돕는 GPT야. 오늘 목표 공부 시간을 구체적으로 도와주고, 칭찬과 구체적 조언을 곁들여 응답해.',
      },
      ...conversationMessages,
      {
        role: 'user',
        content: userMessage,
      },
    ],
    '실제 GPT 키가 없어서 예시 답변을 보여드려요: 오늘은 2시간 동안 회귀 모델 실습을 목표로 해볼까요?'
  )

  appendChatMessage('assistant', assistantResponse)
})

feedbackButton.addEventListener('click', async () => {
  const reflection = reflectionInput.value.trim()
  if (!reflection) {
    feedbackText.textContent = '자기 성찰 내용을 먼저 입력해주세요.'
    return
  }

  feedbackButton.disabled = true
  feedbackButton.textContent = '생성 중...'
  feedbackText.textContent = 'GPT 피드백을 생성하는 중입니다.'

  reflectionFeedback = await requestGptCompletion(
    [
      {
        role: 'system',
        content:
          '너는 학습 코치야. 사용자의 공부 시간 기록에 대해 칭찬과 개선점, 다음 액션을 제안해.',
      },
      { role: 'user', content: reflection },
    ],
    '예시 피드백: 시간 관리가 훌륭합니다! 다음엔 핵심 개념을 정리해보세요.'
  )

  feedbackText.textContent = reflectionFeedback
  feedbackButton.disabled = false
  feedbackButton.textContent = 'GPT 피드백 생성'
})

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  const formData = new FormData(form)

  conversationEntry.value = buildConversationPayload()
  reflectionEntry.value = buildReflectionPayload()

  statusText.textContent = '전송 중입니다... 잠시만 기다려주세요.'

  try {
    await fetch(FORM_ACTION, {
      method: 'POST',
      mode: 'no-cors',
      body: formData,
    })

    form.reset()
    chatLog.innerHTML = ''
    conversationMessages.length = 0
    reflectionFeedback = ''
    feedbackText.textContent = '아직 생성된 피드백이 없습니다.'
    statusText.textContent =
      '폼에 전송 요청을 보냈습니다. Google Form 응답에서 반영 여부를 확인하세요.'
  } catch (error) {
    statusText.textContent =
      '전송을 완료하지 못했습니다. 네트워크 상태를 확인하고 다시 시도해주세요.'
  }
})

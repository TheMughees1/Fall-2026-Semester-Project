import { $, on, val, esc, btn, field, select, post, python, textFile, ico, notice } from './ui.js'
import { searchPages } from './analysis.js'
import { physics } from './study.js'
const sessions = new Map()
let chosen = '',
  stamp = 0
function linked(m) {
  const refs = m.sources || []
  const body = esc(m.content).replace(/〔(\d+)〕/g, (s, n) =>
    refs[n - 1]
      ? `<a href="${esc(refs[n - 1].url)}" target="_blank" rel="noopener noreferrer">[${n}]</a>`
      : s,
  )
  return `<article class="turn ${m.role}"><small>${esc(m.label || 'You')}</small><div dir="auto">${body}</div>${refs.length ? `<footer>${refs.map((r, i) => `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">[${i + 1}] ${esc(r.title)} · ${esc(new URL(r.url).hostname)} ↗</a>`).join('')}</footer>` : ''}</article>`
}
export function tutor(root) {
  const id = ++stamp
  root.innerHTML = `<div class="cols tutor"><section class="box flow">
 <h2>Ask Sightline</h2><div id="aiStatus" role="status">Checking available engines…</div>
 <div id="aiOptions"></div><div id="aiConfig"></div>
 <div id="aiHint" class="note"></div>
 <label id="aiAgree" hidden><input type="checkbox" id="aiOK"> Send this conversation to OpenAI, including web search in Research mode. API charges may apply.</label>
 <label id="wikiAgree" hidden><input type="checkbox" id="wikiOK"> Send only the search topic to English Wikipedia.</label>
 <div id="askBox">${field('Message', '<textarea dir="auto" rows="4" maxlength="11000" id="prompt" placeholder="Ask a question or follow up…"></textarea>')}</div>
 <div id="aiError" role="alert"></div>
 <div class="row">${btn('send', 'Send', 'Send', 'primary', 'disabled')}${btn('idea', 'Example', 'Sparkles', 'flat')}</div>
 <details><summary>Connect a chat model</summary><p>OpenAI · Close the app and run START_AI.bat. Supply your API key in the private terminal prompt. Never paste it into a message.</p>
 <p>Local AI · Install <a href="https://ollama.com/download" rel="noreferrer" target="_blank">Ollama</a> on this PC. Run SETUP_LOCAL_AI.bat once to download a model. Then refresh the list.</p>
 ${python ? btn('refreshAI', 'Refresh engines', 'Sparkles', 'flat') : 'Open the full Windows app to use these engines.'}</details>
 </section><section class="box flow" id="aiRoom"><div class="row"><h2>Conversation</h2>${btn('saveChat', 'Export', 'Download', 'flat')}${btn('clearChat', 'New chat', 'Trash2', 'flat')}</div><div id="aiStream" aria-live="polite"></div><small>History stays in this tab. Up to 9 previous exchanges are used per AI request. Check important facts against the linked sources.</small></section></div>`
  let caps = { models: [], openai: false },
    log = [],
    pending = false
  const alive = () => id === stamp && root.isConnected && !!$('#aiStream')
  const hint = () => {
    let k = val('provider'),
      mode = val('aiMode'),
      wiki = k === 'wiki' || (k === 'ollama' && mode === 'research')
    $('#aiAgree').hidden = k !== 'openai'
    $('#wikiAgree').hidden = !wiki
    $('#aiOK').checked = $('#wikiOK').checked = false
    if ($('#topicBox')) $('#topicBox').hidden = !wiki
    $('#prompt').maxLength = k === 'wiki' ? 240 : 11000
    $('#prompt').placeholder =
      k === 'wiki' ? 'English topic, e.g. Cori cycle' : 'Ask a question or follow up…'
    $('#aiHint').textContent =
      k === 'notes'
        ? 'Quotes from your notes only. For conversation, connect a chat model.'
        : k === 'wiki'
          ? 'English Wikipedia excerpts with article links. This is a reference lookup, not a chatbot.'
          : k === 'browser'
            ? 'Browser AI may need a model download. No live search.'
            : mode === 'research'
              ? k === 'openai'
                ? 'Searches the web and requires linked citations. Check publication dates and source quality.'
                : 'Your model answers from Wikipedia excerpts. Enter a separate English search topic.'
              : mode === 'think'
                ? 'Checks assumptions and explains the solution. No live sources.'
                : 'Conversational replies with follow-up context. No web search.'
    $('#aiError').textContent = ''
  }
  function show(extra = '') {
    const stream = $('#aiStream')
    stream.innerHTML =
      log.map(linked).join('') + extra ||
      `<div class="aiWelcome">${ico('Sparkles', 34)}<h2>${val('provider') === 'wiki' ? 'Explore a topic' : val('provider') === 'notes' ? 'Find a passage' : 'What are you curious about?'}</h2><p>${val('provider') === 'wiki' ? 'Try an English topic to see reference excerpts.' : val('provider') === 'notes' ? 'Try “momentum” in the sample notes.' : 'Try “Cori cycle asaan Roman Urdu mein samjhao”, then ask “Iski ek example do.”'}</p></div>`
    stream.scrollTop = stream.scrollHeight
    $('#saveChat').disabled = $('#clearChat').disabled = !log.length || pending
  }
  function switchThread() {
    chosen = val('provider')
    const key = chosen + '|' + (val('aiModel') || '')
    if (!sessions.has(key)) sessions.set(key, [])
    log = sessions.get(key)
    $('#prompt').value = ''
    hint()
    show()
  }
  function configure() {
    const k = val('provider'),
      ai = ['openai', 'ollama'].includes(k)
    $('#aiConfig').innerHTML =
      (k === 'ollama'
        ? field(
            'Local model',
            '<select id="aiModel">' +
              caps.models.map((m) => '<option>' + esc(m) + '</option>').join('') +
              '</select>',
          )
        : '') +
      (ai
        ? field(
            'Mode',
            select('aiMode', {
              chat: 'Chat',
              think: 'Think · explain & check',
              research: k === 'openai' ? 'Research · live web' : 'Research · Wikipedia',
            }),
          ) +
          field(
            'Language',
            select('aiLang', {
              auto: 'Match my message',
              roman: 'Roman Urdu',
              english: 'English',
              urdu: 'اردو',
            }),
          )
        : '') +
      (k === 'ollama'
        ? '<div id="topicBox" hidden>' +
          field(
            'English search topic',
            '<input id="aiTopic" maxlength="240" placeholder="e.g. Cori cycle">',
          ) +
          '</div>'
        : '') +
      (k === 'notes'
        ? field(
            'Study notes',
            `<textarea id="context" dir="auto" rows="5" maxlength="100000">${esc(physics)}</textarea>`,
          )
        : '')
    on('aiMode', hint, 'change')
    on('aiModel', switchThread, 'change')
    switchThread()
  }
  async function refresh() {
    if (pending) return
    const previous = val('provider'),
      draft = val('prompt')
    $('#send').disabled = true
    let failed = false
    if (python)
      try {
        caps = await post('chat', { provider: 'status' })
      } catch {
        failed = true
      }
    if (!alive()) return
    const engines = {
      ...(caps.openai ? { openai: 'OpenAI · API' } : {}),
      ...(caps.models.length ? { ollama: 'Ollama · this PC' } : {}),
      ...(window.LanguageModel ? { browser: 'Browser AI' } : {}),
      ...(python ? { wiki: 'Wikipedia · no key' } : {}),
      notes: 'Offline notes',
    }
    $('#aiStatus').textContent = failed
      ? 'Model check failed. Restart the Python app.'
      : !python
        ? 'HTML edition · open START_AI.bat for live research.'
        : caps.openai || caps.models.length
          ? 'Detected · ' +
            [
              caps.openai ? 'OpenAI key present' : '',
              caps.models.length ? caps.models.length + ' local model(s)' : '',
            ]
              .filter(Boolean)
              .join(' / ')
          : 'No connected chat model. Open setup below for AI chat.'
    $('#aiOptions').innerHTML = field('Engine', select('provider', engines))
    if (engines[chosen]) $('#provider').value = chosen
    on('provider', configure, 'change')
    configure()
    if (previous === val('provider')) $('#prompt').value = draft
    $('#send').disabled = false
  }
  on('refreshAI', refresh)
  on('idea', () => {
    const k = val('provider')
    $('#prompt').value =
      k === 'wiki'
        ? 'Cori cycle'
        : k === 'notes'
          ? 'What is momentum?'
          : val('aiMode') === 'research'
            ? 'Cori cycle ka role Roman Urdu mein sources ke sath samjhao.'
            : 'Cori cycle simple Roman Urdu mein samjhao.'
    if ($('#aiTopic')) $('#aiTopic').value = 'Cori cycle'
  })
  on('clearChat', () => {
    log.length = 0
    $('#prompt').value = ''
    hint()
    show()
  })
  on('saveChat', () =>
    textFile(
      'Sightline-Conversation.txt',
      log
        .map((m) =>
          [
            m.label || 'You',
            m.content,
            ...(m.sources || []).map((r, i) => '[' + (i + 1) + '] ' + r.title + ' ' + r.url),
          ].join('\n'),
        )
        .join('\n\n'),
    ),
  )
  async function send() {
    if (pending || $('#send').disabled) return
    const provider = val('provider'),
      content = val('prompt').trim(),
      mode = val('aiMode') || 'chat',
      user = { role: 'user', content }
    const err = $('#aiError')
    err.textContent = ''
    if (!content) {
      err.textContent = 'Write a question first.'
      return
    }
    if (
      (!$('#aiAgree').hidden && !$('#aiOK').checked) ||
      (!$('#wikiAgree').hidden && !$('#wikiOK').checked)
    ) {
      err.textContent = 'Confirm the external request above first.'
      return
    }
    const messages = [
      ...log.slice(-18).map((m) => ({ role: m.role, content: m.content.slice(0, 12000) })),
      user,
    ]
    pending = true
    const controls = root.querySelectorAll(
      '.tutor section:first-child input,.tutor section:first-child select,.tutor section:first-child textarea,.tutor section:first-child button',
    )
    controls.forEach((c) => (c.disabled = true))
    show(
      linked(user) +
        '<p class="note">' +
        (mode === 'research' || provider === 'wiki' ? 'Requesting sources…' : 'Preparing reply…') +
        '</p>',
    )
    try {
      let r
      if (provider === 'notes') {
        const a = searchPages([{ page: 1, text: val('context') }], content, 4)
        r = { text: a.message || a.passages.map((p) => p.text).join('\n\n'), label: 'Notes · excerpts' }
      } else if (provider === 'browser') {
        const session = await LanguageModel.create()
        try {
          r = {
            text: await session.prompt(messages.map((m) => m.role + ': ' + m.content).join('\n')),
            label: 'Browser AI',
          }
        } finally {
          session.destroy()
        }
      } else
        r = await post('chat', {
          provider,
          mode,
          language: val('aiLang') || 'auto',
          model: val('aiModel'),
          topic: val('aiTopic'),
          messages: provider === 'wiki' ? [user] : messages,
          consent: $('#aiOK').checked,
          lookupConsent: $('#wikiOK').checked,
        })
      if (!alive()) return
      log.push(user, { role: 'assistant', content: r.text, label: r.label, sources: r.sources })
      $('#prompt').value = ''
      if (innerWidth < 890) $('#aiRoom').scrollIntoView({ behavior: 'smooth' })
    } catch (e) {
      err.textContent = e.message
    } finally {
      pending = false
      controls.forEach((c) => (c.disabled = false))
      if (alive()) show()
    }
  }
  on('send', send)
  on(
    'prompt',
    (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && innerWidth >= 890) {
        e.preventDefault()
        send()
      }
    },
    'keydown',
  )
  refresh()
}

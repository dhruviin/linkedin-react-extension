const LINKEDIN_URL_PATTERN = '*://*.linkedin.com/*'

async function getLinkedInTab() {
  const [activeTab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
    url: LINKEDIN_URL_PATTERN,
  })

  if (activeTab) {
    return activeTab
  }

  const [fallbackTab] = await chrome.tabs.query({ url: LINKEDIN_URL_PATTERN })
  return fallbackTab
}

async function runInLinkedInTab(payload) {
  const tab = await getLinkedInTab()

  if (!tab?.id) {
    return { error: 'OPEN_A_LINKEDIN_TAB_FIRST' }
  }

  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: async (request) => {
      const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms))
      const text = (value) => value?.replace(/\s+/g, ' ').trim() ?? ''
      const escapeHtml = (value) =>
        value
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;')
          .replaceAll('"', '&quot;')

      const getConversationId = (node, index = 0) => {
        const href = node?.getAttribute('href') || ''
        const idFromHref = href.match(/conversationUrn=([^&]+)/)?.[1]
        const idFromDataset =
          node?.dataset?.conversationId ||
          node?.dataset?.controlName ||
          node?.closest('[data-conversation-id]')?.dataset?.conversationId

        return idFromHref || idFromDataset || `conversation-${index}`
      }

      const getConversationHref = (node) => node?.getAttribute('href') || ''

      const collectConversations = () =>
        Array.from(
          document.querySelectorAll(
            '.msg-conversations-container__convo-item-link, .msg-conversation-listitem__link',
          ),
        )
          .map((node, index) => {
            const name =
              text(
                node.querySelector(
                  '.msg-conversation-listitem__participant-names, .msg-conversation-card__participant-names',
                )?.textContent,
              ) ||
              text(node.getAttribute('aria-label')) ||
              `Conversation ${index + 1}`

            const snippet = text(
              node.querySelector(
                '.msg-conversation-listitem__message-snippet, .msg-conversation-card__message-snippet',
              )?.textContent,
            )
            const time = text(
              node.querySelector('time, .msg-conversation-listitem__time-stamp')?.textContent,
            )
            const unread = text(
              node.querySelector(
                '.msg-conversation-listitem__unread-count, .notification-badge',
              )?.textContent,
            )
            const active =
              node.getAttribute('aria-current') === 'true' ||
              node.closest('li')?.classList.contains('msg-conversation-listitem--active') ||
              false

            return {
              id: getConversationId(node, index),
              href: getConversationHref(node),
              name,
              snippet,
              time,
              unread,
              active,
            }
          })
          .filter((item) => item.name)

      const collectMessages = (fallbackParticipantName = '') => {
        const listRoot =
          document.querySelector('.msg-s-message-list-content') ||
          document.querySelector('.msg-s-message-list-container ul') ||
          document.querySelector('.msg-s-message-list')

        if (!listRoot) {
          return []
        }

        const listItems = Array.from(listRoot.children).filter((node) => {
          if (!(node instanceof HTMLElement)) return false
          if (node.closest('form')) return false
          return (
            node.querySelector('.msg-s-event-listitem__body') ||
            node.querySelector('.msg-s-message-group__messages')
          )
        })

        const messages = []
        let lastKnownOtherSender = text(fallbackParticipantName)
        let lastKnownMineSender = 'You'

        listItems.forEach((item, itemIndex) => {
          const senderName = text(
            item.querySelector(
              '.msg-s-message-group__name, .msg-s-event-listitem__participant-name',
            )?.textContent,
          )
          const itemTime = text(
            item.querySelector('time, .msg-s-message-group__timestamp')?.textContent,
          )
          const isItemMine =
            item.classList.contains('msg-s-message-group--you') ||
            item.classList.contains('msg-s-event-listitem--self') ||
            !!item.querySelector('.msg-s-message-group__meta--self')

          const bodyNodes = Array.from(
            item.querySelectorAll('.msg-s-event-listitem__body'),
          ).filter((node) => {
            if (!(node instanceof HTMLElement)) return false
            if (node.closest('form')) return false
            if (node.querySelector('button, textarea, input')) return false
            return true
          })

          bodyNodes.forEach((bodyNode, bodyIndex) => {
            const messageText = text(bodyNode.textContent)

            if (!messageText) {
              return
            }

            const isMine =
              isItemMine ||
              bodyNode.closest('.msg-s-message-group--you') !== null ||
              bodyNode.closest('.msg-s-event-listitem--self') !== null

            const resolvedSender = isMine
              ? lastKnownMineSender
              : senderName || lastKnownOtherSender || text(fallbackParticipantName) || 'LinkedIn user'

            if (isMine) {
              lastKnownMineSender = 'You'
            } else if (senderName) {
              lastKnownOtherSender = senderName
            }

            const previousMessage = messages[messages.length - 1]
            if (
              previousMessage &&
              previousMessage.text === messageText &&
              previousMessage.sender === resolvedSender &&
              previousMessage.time === itemTime
            ) {
              return
            }

            messages.push({
              id:
                item.getAttribute('data-id') ||
                bodyNode.getAttribute('data-id') ||
                `message-${itemIndex}-${bodyIndex}`,
              sender: resolvedSender,
              text: messageText,
              time: itemTime,
              isMe: isMine,
            })
          })
        })

        return messages
      }

      const getActiveComposer = () => {
        const threadContainers = [
          document.querySelector('.msg-thread'),
          document.querySelector('.msg-s-message-list-container')?.closest('.msg-thread'),
          document.querySelector('.msg-overlay-conversation-bubble--active'),
          document.querySelector('.msg-overlay-conversation-bubble'),
          document.querySelector('.msg-s-message-list-container'),
        ].filter(Boolean)

        const allForms = Array.from(document.querySelectorAll('form'))
        const forms = allForms.filter((form) => {
          const input =
            form.querySelector('.msg-form__contenteditable[contenteditable="true"]') ||
            form.querySelector('textarea.msg-form__textarea')
          const button = form.querySelector('.msg-form__send-button, button[type="submit"]')

          if (!input || !button) {
            return false
          }

          const style = window.getComputedStyle(form)
          return style.display !== 'none' && style.visibility !== 'hidden'
        })

        const scopedForm =
          threadContainers
            .map((container) => forms.find((form) => container.contains(form)))
            .find(Boolean) || null

        const form =
          scopedForm ||
          forms.find((item) => item.offsetParent !== null) ||
          forms[0] ||
          null

        if (!form) {
          return {
            form: null,
            input: null,
            sendButton: null,
            debug: {
              threadContainers: threadContainers.length,
              visibleForms: forms.length,
              allForms: allForms.length,
            },
          }
        }

        const input =
          form.querySelector('.msg-form__contenteditable[contenteditable="true"]') ||
          form.querySelector('textarea.msg-form__textarea')
        const sendButton =
          form.querySelector('.msg-form__send-button') ||
          form.querySelector('button[type="submit"]')

        return {
          form,
          input,
          sendButton,
          debug: {
            threadContainers: threadContainers.length,
            visibleForms: forms.length,
            inputTag: input?.tagName || null,
            inputClass: input?.className || null,
            sendDisabled:
              sendButton?.disabled ??
              sendButton?.getAttribute('aria-disabled') ??
              null,
            sendClass: sendButton?.className || null,
          },
        }
      }

      const collectSnapshot = () => {
        const conversations = collectConversations()
        const activeConversationPreview = conversations.find((item) => item.active) || null
        const headerConversationName = text(
          document.querySelector(
            '.msg-thread__link-to-profile span[aria-hidden="true"], .msg-thread__participant-names',
          )?.textContent,
        )
        const fallbackParticipantName =
          activeConversationPreview?.name || headerConversationName || ''
        const messages = collectMessages(fallbackParticipantName)
        const activeConversation =
          activeConversationPreview ||
          (messages.length > 0
            ? {
                id: window.location.href,
                href: window.location.href,
                name:
                  fallbackParticipantName || 'Current conversation',
                snippet: '',
                time: '',
                unread: '',
                active: true,
              }
            : null)

        const composer = getActiveComposer()

        return {
          page: {
            title: document.title,
            url: window.location.href,
          },
          conversations,
          activeConversation: activeConversation
            ? {
                ...activeConversation,
                messages,
                canReply: Boolean(composer.input),
              }
            : null,
        }
      }

      const waitForSentMessage = async (messageText) => {
        for (let attempt = 0; attempt < 8; attempt += 1) {
          await wait(500)
          const snapshot = collectSnapshot()
          const matchedMessage = snapshot.activeConversation?.messages?.find(
            (message) => text(message.text) === text(messageText),
          )

          if (matchedMessage) {
            return { success: true, snapshot }
          }
        }

        return { success: false, snapshot: collectSnapshot() }
      }

      if (request.action === 'openConversation') {
        const links = Array.from(
          document.querySelectorAll(
            '.msg-conversations-container__convo-item-link, .msg-conversation-listitem__link',
          ),
        )

        const target = links.find((node, index) => getConversationId(node, index) === request.conversationId)

        if (!target) {
          return { success: false, error: 'CONVERSATION_NOT_FOUND' }
        }

        target.click()

        for (let attempt = 0; attempt < 10; attempt += 1) {
          await wait(120)
          const snapshot = collectSnapshot()
          if (snapshot.activeConversation?.id === request.conversationId) {
            return { success: true, snapshot }
          }
        }

        return { success: true, snapshot: collectSnapshot() }
      }

      if (request.action === 'sendReply') {
        const { form, input, sendButton, debug } = getActiveComposer()

        if (!input) {
          return { success: false, error: 'REPLY_BOX_NOT_FOUND', debug }
        }

        form?.scrollIntoView?.({ block: 'nearest' })
        input.focus()

        if (input.tagName === 'DIV') {
          input.click()
          input.innerHTML = `<p>${escapeHtml(request.message)}</p>`

          const selection = window.getSelection()
          const range = document.createRange()
          range.selectNodeContents(input)
          selection?.removeAllRanges()
          range.collapse(false)
          selection?.addRange(range)
        } else {
          const prototype = Object.getPrototypeOf(input)
          const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value')
          descriptor?.set?.call(input, request.message)
          if (input.value !== request.message) {
            input.value = request.message
          }
        }

        input.dispatchEvent(
          new InputEvent('beforeinput', {
            bubbles: true,
            cancelable: true,
            data: request.message,
            inputType: 'insertText',
          }),
        )
        input.dispatchEvent(
          new InputEvent('input', {
            bubbles: true,
            data: request.message,
            inputType: 'insertText',
          }),
        )
        input.dispatchEvent(new Event('change', { bubbles: true }))
        input.dispatchEvent(new Event('blur', { bubbles: true }))
        input.focus()
        input.dispatchEvent(new KeyboardEvent('keyup', { key: 'h', bubbles: true }))

        await wait(450)

        const sendDisabled =
          !sendButton ||
          sendButton.disabled ||
          sendButton.getAttribute('aria-disabled') === 'true'

        if (!sendDisabled) {
          sendButton.click()
          const clickResult = await waitForSentMessage(request.message)

          if (clickResult.success) {
            return clickResult
          }
        }

        if (form && typeof form.requestSubmit === 'function') {
          form.requestSubmit()
          const submitResult = await waitForSentMessage(request.message)

          if (submitResult.success) {
            return submitResult
          }
        }

        input.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Enter',
            code: 'Enter',
            which: 13,
            keyCode: 13,
            bubbles: true,
          }),
        )
        input.dispatchEvent(
          new KeyboardEvent('keypress', {
            key: 'Enter',
            code: 'Enter',
            which: 13,
            keyCode: 13,
            bubbles: true,
          }),
        )
        input.dispatchEvent(
          new KeyboardEvent('keyup', {
            key: 'Enter',
            code: 'Enter',
            which: 13,
            keyCode: 13,
            bubbles: true,
          }),
        )
        const enterResult = await waitForSentMessage(request.message)

        if (!enterResult.success) {
          return {
            success: false,
            error: 'SEND_BUTTON_DISABLED',
            debug: {
              ...debug,
              sendDisabled:
                sendButton?.disabled ??
                sendButton?.getAttribute('aria-disabled') ??
                null,
              inputText: input.tagName === 'DIV' ? text(input.textContent) : input.value,
            },
          }
        }

        return enterResult
      }

      return collectSnapshot()
    },
    args: [payload],
  })

  return result?.result ?? null
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  const processRequest = async () => {
    try {
      if (request.action === 'GET_LINKEDIN_SNAPSHOT') {
        const snapshot = await runInLinkedInTab({ action: 'collectSnapshot' })
        sendResponse(snapshot ?? { error: 'SNAPSHOT_UNAVAILABLE' })
        return
      }

      if (request.action === 'OPEN_LINKEDIN_CONVERSATION') {
        const response = await runInLinkedInTab({
          action: 'openConversation',
          conversationId: request.conversationId,
        })
        sendResponse(response ?? { error: 'OPEN_CONVERSATION_FAILED' })
        return
      }

      if (request.action === 'SEND_LINKEDIN_REPLY') {
        const response = await runInLinkedInTab({
          action: 'sendReply',
          message: request.message,
        })
        sendResponse(response ?? { error: 'SEND_REPLY_FAILED' })
        return
      }

      sendResponse({ error: 'UNKNOWN_ACTION' })
    } catch (error) {
      sendResponse({ error: error.message || 'BACKGROUND_REQUEST_FAILED' })
    }
  }

  processRequest()
  return true
})

import { useCallback, useEffect, useState } from 'react'
import './App.css'

const VIEW_STATE_KEY = 'workspace_panel_view_state'

function App() {
  const [snapshot, setSnapshot] = useState(null)
  const [conversationCache, setConversationCache] = useState({})
  const [selectedConversationId, setSelectedConversationId] = useState(null)
  const [pendingConversation, setPendingConversation] = useState(null)
  const [view, setView] = useState('list')
  const [draft, setDraft] = useState('')
  const [isSyncing, setIsSyncing] = useState(false)
  const [isOpening, setIsOpening] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [status, setStatus] = useState('Open your workspace tab, then sync.')

  const conversations = snapshot?.conversations ?? []
  const activeConversation = snapshot?.activeConversation ?? null
  const selectedConversation =
    conversations.find((conversation) => conversation.id === selectedConversationId) || null
  const cachedConversation = selectedConversationId ? conversationCache[selectedConversationId] : null
  const visibleConversation = activeConversation?.id === selectedConversationId ? activeConversation : cachedConversation
  const threadTitle =
    visibleConversation?.name || pendingConversation?.name || selectedConversation?.name || 'Activity record'

  const formatError = (response, fallback) => {
    if (!response) {
      return fallback
    }

    if (!response.debug) {
      return response.error || fallback
    }

    return `${response.error || fallback} | ${JSON.stringify(response.debug)}`
  }

  const readSavedViewState = () => {
    try {
      const raw = window.localStorage.getItem(VIEW_STATE_KEY)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }

  const saveViewState = useCallback((nextView, conversationId = null) => {
    try {
      window.localStorage.setItem(
        VIEW_STATE_KEY,
        JSON.stringify({
          view: nextView,
          conversationId,
        }),
      )
    } catch {
      // Ignore popup storage issues.
    }
  }, [])

  const refreshSnapshot = useCallback((nextStatus = 'Workspace refreshed.', options = {}) => {
    const { openThread = false, preferredConversationId = null } = options

    if (!chrome?.runtime) {
      setStatus('This panel is only available inside the extension.')
      return
    }

    setIsSyncing(true)

    chrome.runtime.sendMessage({ action: 'GET_LINKEDIN_SNAPSHOT' }, (response) => {
      setIsSyncing(false)

      if (chrome.runtime.lastError) {
        setStatus(chrome.runtime.lastError.message)
        return
      }

      if (!response || response.error) {
        setSnapshot(null)
        setStatus(formatError(response, 'Could not read workspace data.'))
        return
      }

      setSnapshot(response)
      if (response.activeConversation?.id) {
        setConversationCache((current) => ({
          ...current,
          [response.activeConversation.id]: response.activeConversation,
        }))
      }
      const matchedConversation =
        (preferredConversationId &&
          (response.activeConversation?.id === preferredConversationId
            ? response.activeConversation
            : response.conversations?.find((conversation) => conversation.id === preferredConversationId))) ||
        null
      const nextSelectedId = matchedConversation?.id || response.activeConversation?.id || null

      setSelectedConversationId(nextSelectedId)

      if (openThread && nextSelectedId) {
        setPendingConversation(matchedConversation)
        setView('thread')
        saveViewState('thread', nextSelectedId)
      } else {
        setPendingConversation(null)
        setView('list')
        saveViewState('list', null)
      }

      setStatus(nextStatus)
    })
  }, [saveViewState])

  useEffect(() => {
    const savedState = readSavedViewState()
    const timeoutId = window.setTimeout(() => {
      refreshSnapshot('Workspace refreshed.', {
        openThread: savedState?.view === 'thread',
        preferredConversationId: savedState?.conversationId || null,
      })
    }, 0)

    return () => window.clearTimeout(timeoutId)
  }, [refreshSnapshot])

  const handleConversationOpen = (conversationId) => {
    if (!chrome?.runtime) {
      return
    }

    const clickedConversation =
      conversations.find((conversation) => conversation.id === conversationId) || null

    setIsOpening(true)
    setSelectedConversationId(conversationId)
    setPendingConversation(clickedConversation)
    setView('thread')
    saveViewState('thread', conversationId)
    setStatus('Opening entry...')

    chrome.runtime.sendMessage(
      { action: 'OPEN_LINKEDIN_CONVERSATION', conversationId },
      (response) => {
        setIsOpening(false)

        if (chrome.runtime.lastError) {
          setStatus(chrome.runtime.lastError.message)
          return
        }

        if (!response?.success) {
          setView('list')
          setPendingConversation(null)
          setStatus(formatError(response, 'Could not open that entry.'))
          return
        }

        setSnapshot(response.snapshot)
        if (response.snapshot?.activeConversation?.id) {
          setConversationCache((current) => ({
            ...current,
            [response.snapshot.activeConversation.id]: response.snapshot.activeConversation,
          }))
        }
        setSelectedConversationId(response.snapshot?.activeConversation?.id ?? conversationId)
        setPendingConversation(null)
        setView('thread')
        saveViewState('thread', response.snapshot?.activeConversation?.id ?? conversationId)
        setStatus('Entry opened. You can add an update from here.')
      },
    )
  }

  const handleReply = (event) => {
    event.preventDefault()

    const message = draft.trim()
    if (!message || !activeConversation) {
      return
    }

    setIsSending(true)
    setStatus(`Saving update for ${activeConversation.name || 'current entry'}...`)

    chrome.runtime.sendMessage({ action: 'SEND_LINKEDIN_REPLY', message }, (response) => {
      setIsSending(false)

      if (chrome.runtime.lastError) {
        setStatus(chrome.runtime.lastError.message)
        return
      }

      if (!response?.success) {
        setStatus(formatError(response, 'Update was not saved.'))
        return
      }

      setDraft('')
      setSnapshot(response.snapshot)
      if (response.snapshot?.activeConversation?.id) {
        setConversationCache((current) => ({
          ...current,
          [response.snapshot.activeConversation.id]: response.snapshot.activeConversation,
        }))
      }
      setSelectedConversationId(response.snapshot?.activeConversation?.id ?? selectedConversationId)
      setPendingConversation(null)
      saveViewState('thread', response.snapshot?.activeConversation?.id ?? selectedConversationId)
      setStatus('Update saved.')
    })
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="title-wrap">
          <p className="eyebrow">Workspace Panel</p>
          <h1>{view === 'thread' ? threadTitle : 'Today overview'}</h1>
          <p className="subtitle">
            {view === 'thread'
              ? 'Review updates and add a quick note.'
              : 'Open an entry to review recent activity.'}
          </p>
        </div>
        <div className="topbar-actions">
          {view === 'thread' ? (
            <button
              className="ghost-button"
              type="button"
              onClick={() => {
                setView('list')
                setDraft('')
                setPendingConversation(null)
                saveViewState('list', null)
              }}
            >
              All entries
            </button>
          ) : null}
          <button className="ghost-button" type="button" onClick={() => refreshSnapshot()} disabled={isSyncing}>
            {isSyncing ? 'Syncing...' : 'Sync'}
          </button>
        </div>
      </header>

      <p className="status-banner">{status}</p>

      {view === 'list' ? (
        <section className="single-pane">
          <article className="card conversations-card full-height">
            <div className="section-heading">
              <div>
                <p className="section-label">Entries</p>
                <h2>Recent items</h2>
              </div>
            </div>

            <div className="conversation-list expanded">
              {conversations.length > 0 ? (
                conversations.map((conversation) => {
                  const isActive = selectedConversationId === conversation.id
                  return (
                    <button
                      className={`conversation-item ${isActive ? 'is-active' : ''}`}
                      key={conversation.id}
                      type="button"
                      onClick={() => handleConversationOpen(conversation.id)}
                    >
                      <div className="conversation-title-row">
                        <strong>{conversation.name}</strong>
                        <span>{conversation.time || 'Now'}</span>
                      </div>
                      <p>{conversation.snippet || 'No preview available.'}</p>
                      <div className="conversation-meta">
                        <span>{conversation.unread ? `${conversation.unread} pending` : 'Synced'}</span>
                        {conversation.active ? <span>Active</span> : null}
                      </div>
                    </button>
                  )
                })
              ) : (
                <p className="empty-copy">
                  No entries were detected. Open the workspace tab and sync again.
                </p>
              )}
            </div>
          </article>
        </section>
      ) : (
        <section className="single-pane">
          <article className="card thread-card full-height">
            <div className="section-heading">
              <div>
                <p className="section-label">Activity</p>
                <h2>{activeConversation?.name || 'Select an entry'}</h2>
              </div>
            </div>

            <div className="message-list expanded">
              {visibleConversation?.messages?.length ? (
                visibleConversation.messages.map((message) => (
                  <div className={`message-bubble ${message.isMe ? 'is-me' : ''}`} key={message.id}>
                    <span className="message-author">{message.isMe ? 'You' : message.sender}</span>
                    <p>{message.text}</p>
                    {message.time ? <time>{message.time}</time> : null}
                  </div>
                ))
              ) : isOpening && pendingConversation ? (
                <p className="empty-copy">Loading entry details...</p>
              ) : (
                <p className="empty-copy">
                  This entry does not have visible activity yet. Sync again and retry.
                </p>
              )}
            </div>

            <form className="reply-form" onSubmit={handleReply}>
              <label className="composer-label" htmlFor="draft-note">
                Add note
              </label>
              <textarea
                id="draft-note"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder={
                  visibleConversation?.canReply
                    ? 'Type a short update...'
                    : 'Open an entry with an available input field first.'
                }
                disabled={!visibleConversation?.canReply || isSending}
                rows={4}
              />
              <button
                className="primary-button"
                type="submit"
                disabled={!draft.trim() || !visibleConversation?.canReply || isSending}
              >
                {isSending ? 'Saving...' : 'Save update'}
              </button>
            </form>
          </article>
        </section>
      )}
    </div>
  )
}

export default App

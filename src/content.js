// LinkedIn Stealth Bridge: Live
console.log('System Dashboard Helper: Bridge Integrated');

async function voyagerFetch(endpoint) {
  const getCookie = (name) => {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return parts.pop().split(';').shift().replace(/"/g, '');
    return null;
  };
  
  const csrfToken = getCookie('JSESSIONID');
  if (!csrfToken) return { error: 'NOT_LOGGED_IN' };

  try {
    const response = await fetch(`https://www.linkedin.com/voyager/api/${endpoint}`, {
      headers: {
        'x-restli-protocol-version': '2.0.0',
        'csrf-token': csrfToken,
        'x-li-lang': 'en_US',
        'accept': 'application/vnd.linkedin.normalized+json+2.1'
      }
    });
    return await response.json();
  } catch (err) {
    return { error: err.message };
  }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'API_FETCH') {
    voyagerFetch(request.endpoint).then(sendResponse);
    return true;
  }
  
  if (request.action === 'SEND_MESSAGE') {
     const input = document.querySelector('.msg-form__contenteditable[contenteditable="true"]') || 
                   document.querySelector('textarea.msg-form__textarea');
     if (input) {
        if (input.tagName === 'DIV') input.innerHTML = `<p>${request.text}</p>`;
        else input.value = request.text;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        setTimeout(() => {
          const sendBtn = document.querySelector('.msg-form__send-button');
          if (sendBtn && !sendBtn.disabled) sendBtn.click();
          sendResponse({ success: true });
        }, 500);
     } else {
        sendResponse({ success: false, error: 'INPUT_NOT_FOUND' });
     }
     return true;
  }
});

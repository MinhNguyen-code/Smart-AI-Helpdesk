// Runs before styles/React; local preference only, no network or account data.
(function(){var theme='light';try{if(localStorage.getItem('sihdesk.theme')==='dark')theme='dark';}catch(_){}document.documentElement.dataset.theme=theme;document.documentElement.style.colorScheme=theme;}());

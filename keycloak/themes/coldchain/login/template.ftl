<#macro registrationLayout bodyClass="" displayInfo=false displayMessage=true displayRequiredFields=false showAnotherWayIfPresent=true>
<!DOCTYPE html>
<html lang="${locale.currentLanguageTag}" data-theme="light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${kcSanitize(msg("loginTitle",(realm.displayName!'')))?no_esc}</title>
  <meta name="robots" content="noindex, nofollow">
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'><circle cx='24' cy='24' r='24' fill='%231A56DB'/><line x1='24' y1='4' x2='24' y2='44' stroke='white' stroke-width='3' stroke-linecap='round'/><line x1='4' y1='24' x2='44' y2='24' stroke='white' stroke-width='3' stroke-linecap='round'/><circle cx='24' cy='24' r='5' fill='white'/></svg>">
  <link rel="stylesheet" href="${url.resourcesPath}/css/coldchain.css">
  <script>
    (function(){var s;try{s=localStorage.getItem('cc-theme')}catch(_){}
    var d=s==='dark'||(s!=='light'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme:dark)').matches);
    document.documentElement.setAttribute('data-theme',d?'dark':'light');})();
  </script>
</head>
<body class="cc-body ${bodyClass}">

<div class="cc-layout">

  <!-- ── Brand Panel ─────────────────────────────────────── -->
  <aside class="cc-brand" aria-hidden="true">
    <div class="cc-brand__inner">
      <div class="cc-brand__logo">
        <svg width="52" height="52" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <circle cx="24" cy="24" r="23" fill="rgba(255,255,255,0.15)" stroke="rgba(255,255,255,0.3)" stroke-width="1"/>
          <!-- Main axes -->
          <line x1="24" y1="4"  x2="24" y2="44" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="4"  y1="24" x2="44" y2="24" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="7"  y1="7"  x2="41" y2="41" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="41" y1="7"  x2="7"  y2="41" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
          <!-- Branch tick marks -->
          <line x1="24" y1="13" x2="20" y2="17" stroke="white" stroke-width="1.8" stroke-linecap="round"/>
          <line x1="24" y1="13" x2="28" y2="17" stroke="white" stroke-width="1.8" stroke-linecap="round"/>
          <line x1="24" y1="35" x2="20" y2="31" stroke="white" stroke-width="1.8" stroke-linecap="round"/>
          <line x1="24" y1="35" x2="28" y2="31" stroke="white" stroke-width="1.8" stroke-linecap="round"/>
          <line x1="13" y1="24" x2="17" y2="20" stroke="white" stroke-width="1.8" stroke-linecap="round"/>
          <line x1="13" y1="24" x2="17" y2="28" stroke="white" stroke-width="1.8" stroke-linecap="round"/>
          <line x1="35" y1="24" x2="31" y2="20" stroke="white" stroke-width="1.8" stroke-linecap="round"/>
          <line x1="35" y1="24" x2="31" y2="28" stroke="white" stroke-width="1.8" stroke-linecap="round"/>
          <!-- Center -->
          <circle cx="24" cy="24" r="4.5" fill="white"/>
          <!-- Endpoint dots -->
          <circle cx="24" cy="4"  r="2.5" fill="rgba(255,255,255,0.9)"/>
          <circle cx="24" cy="44" r="2.5" fill="rgba(255,255,255,0.9)"/>
          <circle cx="4"  cy="24" r="2.5" fill="rgba(255,255,255,0.9)"/>
          <circle cx="44" cy="24" r="2.5" fill="rgba(255,255,255,0.9)"/>
          <circle cx="7"  cy="7"  r="2.5" fill="rgba(255,255,255,0.9)"/>
          <circle cx="41" cy="41" r="2.5" fill="rgba(255,255,255,0.9)"/>
          <circle cx="41" cy="7"  r="2.5" fill="rgba(255,255,255,0.9)"/>
          <circle cx="7"  cy="41" r="2.5" fill="rgba(255,255,255,0.9)"/>
        </svg>
        <span class="cc-brand__name">ColdChain</span>
      </div>

      <h1 class="cc-brand__tagline">Smart Factory<br>Monitoring</h1>
      <p class="cc-brand__sub">Real-time cold chain visibility<br>for your entire supply chain.</p>

      <div class="cc-brand__features">
        <div class="cc-brand__feature">
          <span class="cc-brand__feature-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18">
              <path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z"/>
            </svg>
          </span>
          <span>Temperature Monitoring</span>
        </div>
        <div class="cc-brand__feature">
          <span class="cc-brand__feature-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
          </span>
          <span>Instant Alerts</span>
        </div>
        <div class="cc-brand__feature">
          <span class="cc-brand__feature-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18">
              <line x1="18" y1="20" x2="18" y2="10"/>
              <line x1="12" y1="20" x2="12" y2="4"/>
              <line x1="6"  y1="20" x2="6"  y2="14"/>
            </svg>
          </span>
          <span>Quality Analytics</span>
        </div>
        <div class="cc-brand__feature">
          <span class="cc-brand__feature-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18">
              <rect x="1" y="3" width="15" height="13" rx="1"/>
              <path d="M16 8h4l3 5v3h-7V8z"/>
              <circle cx="5.5"  cy="18.5" r="2.5"/>
              <circle cx="18.5" cy="18.5" r="2.5"/>
            </svg>
          </span>
          <span>Fleet Tracking</span>
        </div>
      </div>
    </div>
    <div class="cc-brand__decor">
      <div class="cc-decor-circle cc-decor-circle--1"></div>
      <div class="cc-decor-circle cc-decor-circle--2"></div>
      <div class="cc-decor-circle cc-decor-circle--3"></div>
    </div>
  </aside>

  <!-- ── Form Panel ──────────────────────────────────────── -->
  <main class="cc-form-panel" role="main">

    <button class="cc-theme-toggle" id="themeToggle" type="button" aria-label="Toggle dark mode">
      <svg class="cc-theme-toggle__icon cc-theme-toggle__icon--sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <circle cx="12" cy="12" r="5"/>
        <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>
      </svg>
      <svg class="cc-theme-toggle__icon cc-theme-toggle__icon--moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
      </svg>
    </button>

    <div class="cc-card">
      <div class="cc-card__header">
        <div class="cc-card__logo-mobile" aria-hidden="true">
          <svg width="30" height="30" viewBox="0 0 48 48" fill="none">
            <circle cx="24" cy="24" r="24" fill="#1A56DB"/>
            <line x1="24" y1="6"  x2="24" y2="42" stroke="white" stroke-width="3" stroke-linecap="round"/>
            <line x1="6"  y1="24" x2="42" y2="24" stroke="white" stroke-width="3" stroke-linecap="round"/>
            <line x1="9"  y1="9"  x2="39" y2="39" stroke="white" stroke-width="3" stroke-linecap="round"/>
            <line x1="39" y1="9"  x2="9"  y2="39" stroke="white" stroke-width="3" stroke-linecap="round"/>
            <circle cx="24" cy="24" r="5" fill="white"/>
          </svg>
          <span>ColdChain</span>
        </div>
        <#nested "header">
      </div>

      <#if displayMessage && message?has_content>
        <div class="cc-alert cc-alert--${message.type}" role="alert">
          <span class="cc-alert__icon" aria-hidden="true">
            <#if message.type = "success">✓
            <#elseif message.type = "warning">!
            <#elseif message.type = "error">✕
            <#else>i</#if>
          </span>
          <span class="cc-alert__text">${kcSanitize(message.summary)?no_esc}</span>
        </div>
      </#if>

      <div class="cc-card__body">
        <#nested "form">
      </div>

      <#if displayInfo>
        <div class="cc-card__info">
          <#nested "info">
        </div>
      </#if>
    </div>

    <div class="cc-form-panel__footer">
      &copy; 2024 SmartFactory &middot; ColdChain Platform
    </div>

  </main>
</div>

<script src="${url.resourcesPath}/js/coldchain.js"></script>
</body>
</html>
</#macro>

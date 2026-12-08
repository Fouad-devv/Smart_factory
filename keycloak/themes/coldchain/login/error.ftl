<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=false ; section>

  <#if section = "header">
    <h2 class="cc-card__title">${msg("errorTitle")}</h2>
  </#if>

  <#if section = "form">
    <div class="cc-error-page">
      <div class="cc-error-page__icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" y1="8" x2="12" y2="12"/>
          <circle cx="12" cy="16" r="0.5" fill="currentColor"/>
        </svg>
      </div>
      <p class="cc-error-page__message">${kcSanitize(message.summary)?no_esc}</p>
      <#if skipLink??>
      <#else>
        <a class="cc-btn cc-btn--outline" href="${url.loginUrl}">${msg("backToLogin")}</a>
      </#if>
    </div>
  </#if>

</@layout.registrationLayout>

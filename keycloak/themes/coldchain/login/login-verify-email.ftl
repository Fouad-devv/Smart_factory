<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=false ; section>

  <#if section = "header">
    <h2 class="cc-card__title">${msg("emailVerifyTitle")}</h2>
  </#if>

  <#if section = "form">
    <div class="cc-verify-email">
      <div class="cc-verify-email__icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
          <polyline points="22,6 12,13 2,6"/>
        </svg>
      </div>
      <p class="cc-verify-email__text">
        ${msg("emailVerifyInstruction1", user.email)}
      </p>
      <p class="cc-verify-email__hint">
        ${msg("emailVerifyInstruction2")}&#160;<a class="cc-link" href="${url.loginAction}">${msg("doClickHere")}</a>&#160;${msg("emailVerifyInstruction3")}
      </p>
    </div>
  </#if>

</@layout.registrationLayout>

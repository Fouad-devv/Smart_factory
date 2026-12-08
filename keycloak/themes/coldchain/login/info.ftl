<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=false ; section>

  <#if section = "header">
    <h2 class="cc-card__title">${msg("infoTitle")}</h2>
  </#if>

  <#if section = "form">
    <div class="cc-info-page">
      <div class="cc-info-page__icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" y1="16" x2="12" y2="12"/>
          <circle cx="12" cy="8" r="0.5" fill="currentColor"/>
        </svg>
      </div>
      <p class="cc-info-page__message">${kcSanitize(message.summary)?no_esc}</p>

      <#if requiredActions??>
        <ul class="cc-required-actions">
          <#list requiredActions>
            <#items as requiredAction>
              <li>${msg("requiredAction.${requiredAction}")}</li>
            </#items>
          </#list>
        </ul>
      </#if>

      <#if skipLink??>
      <#else>
        <#if pageRedirectUri?has_content>
          <a class="cc-btn cc-btn--primary" href="${pageRedirectUri}">${msg("backToApplication")}</a>
        <#elseif actionUri?has_content>
          <a class="cc-btn cc-btn--primary" href="${actionUri}">${msg("proceedWithAction")}</a>
        <#elseif client?? && client.baseUrl?has_content>
          <a class="cc-btn cc-btn--primary" href="${client.baseUrl}">${msg("backToApplication")}</a>
        </#if>
      </#if>
    </div>
  </#if>

</@layout.registrationLayout>

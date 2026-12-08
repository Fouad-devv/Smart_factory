<#import "template.ftl" as layout>
<@layout.registrationLayout
    displayMessage=!messagesPerField.existsError('password','password-confirm')
; section>

  <#if section = "header">
    <h2 class="cc-card__title">${msg("updatePasswordTitle")}</h2>
    <p class="cc-card__subtitle">${msg("updatePasswordCCSubtitle")}</p>
  </#if>

  <#if section = "form">
    <form class="cc-form" action="${url.loginAction}" method="post" id="kc-passwd-update-form">

      <input type="text" id="username" name="username"
        value="${username}" readonly class="cc-hidden"
        autocomplete="username"/>

      <div class="cc-field">
        <label class="cc-label" for="password-new">${msg("passwordNew")}</label>
        <div class="cc-input-wrapper">
          <input class="cc-input <#if messagesPerField.existsError('password')>cc-input--error</#if>"
            id="password-new"
            name="password-new"
            type="password"
            autofocus
            autocomplete="new-password"
            placeholder="${msg("passwordNew")}"
          />
          <button type="button" class="cc-pwd-toggle" onclick="togglePassword('password-new', this)" tabindex="-1" aria-label="${msg("showPassword")}">
            <svg class="cc-eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
        </div>
        <#if messagesPerField.existsError('password')>
          <span class="cc-field__error">${kcSanitize(messagesPerField.getFirstError('password'))?no_esc}</span>
        </#if>
      </div>

      <div class="cc-field">
        <label class="cc-label" for="password-confirm">${msg("passwordConfirm")}</label>
        <div class="cc-input-wrapper">
          <input class="cc-input <#if messagesPerField.existsError('password-confirm')>cc-input--error</#if>"
            id="password-confirm"
            name="password-confirm"
            type="password"
            autocomplete="new-password"
            placeholder="${msg("passwordConfirm")}"
          />
          <button type="button" class="cc-pwd-toggle" onclick="togglePassword('password-confirm', this)" tabindex="-1" aria-label="${msg("showPassword")}">
            <svg class="cc-eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
        </div>
        <#if messagesPerField.existsError('password-confirm')>
          <span class="cc-field__error">${kcSanitize(messagesPerField.getFirstError('password-confirm'))?no_esc}</span>
        </#if>
      </div>

      <#if isAppInitiatedAction??>
        <div class="cc-btn-group">
          <button type="submit" class="cc-btn cc-btn--primary">${msg("doSubmit")}</button>
          <button type="submit" class="cc-btn cc-btn--outline" name="cancel-aia" value="true">${msg("doCancel")}</button>
        </div>
      <#else>
        <button type="submit" class="cc-btn cc-btn--primary cc-btn--full">${msg("doSubmit")}</button>
      </#if>

    </form>
  </#if>

</@layout.registrationLayout>

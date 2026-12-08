<#import "template.ftl" as layout>
<@layout.registrationLayout
    displayMessage=!messagesPerField.existsError('username','password')
; section>

  <#if section = "header">
    <h2 class="cc-card__title">${msg("loginAccountTitle")}</h2>
    <p class="cc-card__subtitle">${msg("loginCCSubtitle")}</p>
  </#if>

  <#if section = "form">
    <form class="cc-form" id="kc-form-login" action="${url.loginAction}" method="post">

      <#if !usernameHidden??>
        <div class="cc-field">
          <label class="cc-label" for="username">
            <#if !realm.loginWithEmailAllowed>${msg("username")}
            <#elseif !realm.registrationEmailAsUsername>${msg("usernameOrEmail")}
            <#else>${msg("email")}</#if>
          </label>
          <input class="cc-input <#if messagesPerField.existsError('username','password')>cc-input--error</#if>"
            id="username"
            name="username"
            type="text"
            value="${(login.username!'')}"
            autocomplete="username"
            autofocus
            placeholder="<#if !realm.loginWithEmailAllowed>${msg("username")}<#elseif !realm.registrationEmailAsUsername>${msg("usernameOrEmail")}<#else>${msg("email")}</#if>"
          />
          <#if messagesPerField.existsError('username','password')>
            <span class="cc-field__error">${kcSanitize(messagesPerField.getFirstError('username','password'))?no_esc}</span>
          </#if>
        </div>
      </#if>

      <div class="cc-field">
        <div class="cc-label-row">
          <label class="cc-label" for="password">${msg("password")}</label>
          <#if realm.resetPasswordAllowed>
            <a class="cc-link" href="${url.loginResetCredentialsUrl}" tabindex="6">${msg("doForgotPassword")}</a>
          </#if>
        </div>
        <div class="cc-input-wrapper">
          <input class="cc-input <#if messagesPerField.existsError('username','password')>cc-input--error</#if>"
            id="password"
            name="password"
            type="password"
            autocomplete="current-password"
            placeholder="${msg("password")}"
          />
          <button type="button" class="cc-pwd-toggle" onclick="togglePassword('password', this)" tabindex="-1" aria-label="${msg("showPassword")}">
            <svg class="cc-eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
        </div>
      </div>

      <#if realm.rememberMe && !usernameHidden??>
        <div class="cc-field cc-field--checkbox">
          <label class="cc-checkbox">
            <input type="checkbox" id="rememberMe" name="rememberMe" <#if login.rememberMe??>checked</#if> tabindex="5">
            <span class="cc-checkbox__mark"></span>
            <span class="cc-checkbox__label">${msg("rememberMe")}</span>
          </label>
        </div>
      </#if>

      <input type="hidden" id="id-hidden-input" name="credentialId"
        <#if auth.selectedCredential?has_content>value="${auth.selectedCredential}"</#if>/>

      <div>
        <button type="submit" class="cc-btn cc-btn--primary cc-btn--full" name="login" tabindex="4">
          ${msg("doLogIn")}
        </button>
      </div>

      <#if realm.registrationAllowed && !registrationDisabled??>
        <p class="cc-form__footer-text">
          ${msg("noAccount")}&#160;<a class="cc-link" href="${url.registrationUrl}" tabindex="6">${msg("doRegister")}</a>
        </p>
      </#if>

    </form>

    <#if social?? && social.providers?has_content>
      <div class="cc-social">
        <p class="cc-social__label">${msg("identity-provider-login-label")}</p>
        <ul class="cc-social__list">
          <#list social.providers as p>
            <li>
              <a class="cc-social__btn" href="${p.loginUrl}" id="social-${p.alias}">
                <span>${p.displayName!p.alias}</span>
              </a>
            </li>
          </#list>
        </ul>
      </div>
    </#if>
  </#if>

</@layout.registrationLayout>

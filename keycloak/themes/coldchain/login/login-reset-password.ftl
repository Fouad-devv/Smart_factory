<#import "template.ftl" as layout>
<@layout.registrationLayout
    displayInfo=true
    displayMessage=!messagesPerField.existsError('username')
; section>

  <#if section = "header">
    <h2 class="cc-card__title">${msg("emailForgotTitle")}</h2>
    <p class="cc-card__subtitle">${msg("emailCCInstruction")}</p>
  </#if>

  <#if section = "form">
    <form class="cc-form" action="${url.loginAction}" method="post">
      <div class="cc-field">
        <label class="cc-label" for="username">
          <#if !realm.loginWithEmailAllowed>${msg("username")}
          <#elseif !realm.registrationEmailAsUsername>${msg("usernameOrEmail")}
          <#else>${msg("email")}</#if>
        </label>
        <input class="cc-input <#if messagesPerField.existsError('username')>cc-input--error</#if>"
          id="username"
          name="username"
          type="text"
          autofocus
          value="${(auth.attemptedUsername!'')}"
          autocomplete="username"
          placeholder="<#if !realm.loginWithEmailAllowed>${msg("username")}<#elseif !realm.registrationEmailAsUsername>${msg("usernameOrEmail")}<#else>${msg("email")}</#if>"
        />
        <#if messagesPerField.existsError('username')>
          <span class="cc-field__error">${kcSanitize(messagesPerField.getFirstError('username'))?no_esc}</span>
        </#if>
      </div>

      <div class="cc-btn-group">
        <a class="cc-btn cc-btn--outline" href="${url.loginUrl}">${msg("backToLogin")}</a>
        <button type="submit" class="cc-btn cc-btn--primary">${msg("doSubmit")}</button>
      </div>
    </form>
  </#if>

  <#if section = "info">
    <p class="cc-info-text">${msg("emailInstructionUsername")}</p>
  </#if>

</@layout.registrationLayout>
